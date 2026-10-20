import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DataProvider } from '../context/DataContext'
import { DemoRepository } from '../data/demo-repository'
import type { RecommendationNavigationState } from '../lib/navigation'
import {
  LEGACY_WALK_TRANSPORT_LABEL,
  WALK_SHORT_TRANSPORT_LABEL,
  WALK_SUSTAINED_TRANSPORT_LABEL,
} from '../lib/transport-options'
import { WearLogPage } from './WearLogPage'

function renderWearLog(state: RecommendationNavigationState) {
  const repository = new DemoRepository()
  const createWearLog = vi.spyOn(repository, 'createWearLog')

  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/wear/outfit-favorite',
          state,
        },
      ]}
    >
      <DataProvider repository={repository}>
        <Routes>
          <Route path="/wear/:outfitId" element={<WearLogPage />} />
          <Route path="/calendar" element={<div>calendar</div>} />
        </Routes>
      </DataProvider>
    </MemoryRouter>,
  )

  return createWearLog
}

const approvedTransportModes = [
  { id: 'transport-walk-short', name: WALK_SHORT_TRANSPORT_LABEL },
  { id: 'transport-walk-sustained', name: WALK_SUSTAINED_TRANSPORT_LABEL },
  { id: 'transport-walk', name: '도보' },
  { id: 'transport-car', name: '차' },
  { id: 'transport-subway', name: '지하철' },
  { id: 'transport-bus', name: '버스' },
]

async function repositoryWithApprovedTransportModes() {
  const repository = new DemoRepository()
  const data = await repository.load()
  data.transportModes = approvedTransportModes
  vi.spyOn(repository, 'load').mockResolvedValue(data)
  return repository
}

function renderWearLogRoute(
  repository: DemoRepository,
  pathname: string,
  state: RecommendationNavigationState = {},
) {
  render(
    <MemoryRouter initialEntries={[{ pathname, state }]}>
      <DataProvider repository={repository}>
        <Routes>
          <Route path="/wear/:outfitId" element={<WearLogPage />} />
          <Route path="/records/:logId/edit" element={<WearLogPage />} />
          <Route path="/calendar" element={<div>calendar</div>} />
        </Routes>
      </DataProvider>
    </MemoryRouter>,
  )
}

const recommendationInput = {
  tempOut: 24,
  tempBack: 20,
  rainCondition: 'no' as const,
  longWalkCondition: 'no' as const,
  placeId: null,
  transportModeId: null,
}

describe('WearLogPage coffee and simplified form', () => {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
  })

  it('기존 기록은 해당 없음이고 커피는 마지막 입력란이며 설명과 HVAC 중첩은 없다', async () => {
    renderWearLogRoute(new DemoRepository(), '/records/log-3/edit')
    const coffee = await screen.findByRole('combobox', { name: '커피' })
    expect(coffee).toHaveValue('none')
    expect(within(coffee).getAllByRole('option').map((option) => option.textContent))
      .toEqual(['해당 없음', '아아', '뜨아'])
    const fields = document.querySelectorAll('.wear-form .field')
    expect(fields[fields.length - 1]).toContainElement(coffee)
    expect(document.querySelector('.wear-form .field-help')).toBeNull()
    expect(screen.queryByText('그날 실제 HVAC')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '냉난방' }).closest('fieldset')).toBeNull()
    expect(screen.getByRole('textbox', { name: '메모' })).not.toHaveAttribute('placeholder')
  })

  it.each(['none', 'iced', 'hot'] as const)('신규 기록의 커피 %s 선택을 저장한다', async (coffee) => {
    const user = userEvent.setup()
    const repository = new DemoRepository()
    const createWearLog = vi.spyOn(repository, 'createWearLog')
    renderWearLogRoute(repository, '/wear/outfit-favorite', { input: recommendationInput })
    await user.selectOptions(await screen.findByRole('combobox', { name: '커피' }), coffee)
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))
    await waitFor(() => expect(createWearLog).toHaveBeenCalledWith(expect.objectContaining({ coffee })))
    expect((await repository.load()).wearLogs.at(-1)?.coffee).toBe(coffee)
  })

  it('아아를 다시 불러와 뜨아로 수정하고 해당 없음으로 지운다', async () => {
    const user = userEvent.setup()
    const repository = new DemoRepository()
    const initial = (await repository.load()).wearLogs.find((log) => log.id === 'log-3')!
    await repository.updateWearLog(initial.id, { ...initial, coffee: 'iced' })
    for (const [before, after] of [['iced', 'hot'], ['hot', 'none']] as const) {
      renderWearLogRoute(repository, '/records/log-3/edit')
      const select = await screen.findByRole('combobox', { name: '커피' })
      await waitFor(() => expect(select).toHaveValue(before))
      await user.selectOptions(select, after)
      await user.click(screen.getByRole('button', { name: '수정 저장' }))
      await screen.findByText('calendar')
      expect((await repository.load()).wearLogs.find((log) => log.id === 'log-3')?.coffee).toBe(after)
      cleanup()
    }
  })
})

describe('WearLogPage weather provenance', () => {
  afterEach(() => {
    cleanup()
  })

  it('적용한 예보값을 수정하지 않으면 원본 예보 출처로 저장한다', async () => {
    window.localStorage.clear()
    const user = userEvent.setup()
    const createWearLog = renderWearLog({
      input: recommendationInput,
      weather: {
        locationId: 'weather-location-chang-4-dong',
        issuedAt: '2026-07-29T05:00:00+09:00',
        tempOut: 24,
        tempBack: 20,
        rainCondition: 'no',
        overridden: false,
      },
    })

    expect(await screen.findByText('기상청 예보')).toBeVisible()
    expect(screen.getByText(/창4동/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({
        temperatureSource: 'weather',
        weatherLocationId: 'weather-location-chang-4-dong',
        weatherIssuedAt: '2026-07-29T05:00:00+09:00',
        weatherOverridden: false,
      }),
    )
  })

  it('예보 온도를 기록 화면에서 바꾸면 직접 수정으로 표시하고 저장한다', async () => {
    window.localStorage.clear()
    const user = userEvent.setup()
    const createWearLog = renderWearLog({
      input: recommendationInput,
      weather: {
        locationId: 'weather-location-chang-4-dong',
        issuedAt: '2026-07-29T05:00:00+09:00',
        tempOut: 24,
        tempBack: 20,
        rainCondition: 'no',
        overridden: false,
      },
    })

    const departure = await screen.findByRole('spinbutton', {
      name: /출발 온도/,
    })
    await waitFor(() => expect(departure).toHaveValue(24))
    fireEvent.change(departure, { target: { value: '23' } })

    expect(screen.getByText('기상청 예보에서 직접 수정')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({
        tempOut: 23,
        temperatureSource: 'weather',
        weatherOverridden: true,
      }),
    )
  })

  it('예보 출처가 없으면 직접 입력으로 저장한다', async () => {
    window.localStorage.clear()
    const user = userEvent.setup()
    const createWearLog = renderWearLog({ input: recommendationInput })

    expect(await screen.findByText('직접 입력')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({
        temperatureSource: 'manual',
        weatherLocationId: null,
        weatherIssuedAt: null,
        weatherOverridden: false,
      }),
    )
  })
})

describe('WearLogPage Transport taxonomy', () => {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
  })

  it.each([
    ['walk_short', 'transport-walk-short', WALK_SHORT_TRANSPORT_LABEL],
    ['walk_sustained', 'transport-walk-sustained', WALK_SUSTAINED_TRANSPORT_LABEL],
  ])('new Wear Log can select %s', async (_concept, transportId, label) => {
    const user = userEvent.setup()
    const repository = await repositoryWithApprovedTransportModes()
    const createWearLog = vi.spyOn(repository, 'createWearLog')
    renderWearLogRoute(repository, '/wear/outfit-favorite', {
      input: recommendationInput,
    })

    const transport = await screen.findByRole('combobox', { name: '교통수단' })
    await user.selectOptions(transport, transportId)
    expect(screen.getByRole('option', { name: label })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({ transportModeId: transportId }),
    )
  })

  it('does not default a new Wear Log to legacy Walk from navigation state', async () => {
    const repository = await repositoryWithApprovedTransportModes()
    renderWearLogRoute(repository, '/wear/outfit-favorite', {
      input: { ...recommendationInput, transportModeId: 'transport-walk' },
    })

    const transport = await screen.findByRole('combobox', { name: '교통수단' })
    await waitFor(() => expect(transport).toHaveValue(''))
    expect(
      screen.queryByRole('option', { name: LEGACY_WALK_TRANSPORT_LABEL }),
    ).not.toBeInTheDocument()
  })

  it('shows legacy Walk while editing and preserves its original ID when another field changes', async () => {
    const user = userEvent.setup()
    const repository = await repositoryWithApprovedTransportModes()
    const updateWearLog = vi.spyOn(repository, 'updateWearLog')
    renderWearLogRoute(repository, '/records/log-3/edit')

    const transport = await screen.findByRole('combobox', { name: '교통수단' })
    await waitFor(() => expect(transport).toHaveValue('transport-walk'))
    expect(
      screen.getByRole('option', { name: LEGACY_WALK_TRANSPORT_LABEL }),
    ).toBeVisible()
    await user.type(screen.getByRole('textbox', { name: '메모' }), '확인')
    await user.click(screen.getByRole('button', { name: '수정 저장' }))

    expect(updateWearLog).toHaveBeenCalledWith(
      'log-3',
      expect.objectContaining({
        memo: '확인',
        transportModeId: 'transport-walk',
      }),
    )
  })

  it.each([
    ['short', 'transport-walk-short'],
    ['sustained', 'transport-walk-sustained'],
  ])('editing legacy Walk can convert to %s', async (_concept, transportId) => {
    const user = userEvent.setup()
    const repository = await repositoryWithApprovedTransportModes()
    const updateWearLog = vi.spyOn(repository, 'updateWearLog')
    renderWearLogRoute(repository, '/records/log-3/edit')

    const transport = await screen.findByRole('combobox', { name: '교통수단' })
    await user.selectOptions(transport, transportId)
    await user.click(screen.getByRole('button', { name: '수정 저장' }))

    expect(updateWearLog).toHaveBeenCalledWith(
      'log-3',
      expect.objectContaining({ transportModeId: transportId }),
    )
  })

  it('keeps longWalkCondition independent from Transport selection', async () => {
    const user = userEvent.setup()
    const repository = await repositoryWithApprovedTransportModes()
    const createWearLog = vi.spyOn(repository, 'createWearLog')
    renderWearLogRoute(repository, '/wear/outfit-favorite', {
      input: recommendationInput,
    })

    await user.selectOptions(
      await screen.findByRole('combobox', { name: '교통수단' }),
      'transport-walk-short',
    )
    await user.selectOptions(screen.getByRole('combobox', { name: '오래 걷기' }), 'yes')
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({
        transportModeId: 'transport-walk-short',
        longWalkCondition: 'yes',
      }),
    )
  })

  it.each([
    ['Car', 'transport-car'],
    ['Subway', 'transport-subway'],
    ['Bus', 'transport-bus'],
  ])('preserves existing %s create behavior', async (_label, transportId) => {
    const user = userEvent.setup()
    const repository = await repositoryWithApprovedTransportModes()
    const createWearLog = vi.spyOn(repository, 'createWearLog')
    renderWearLogRoute(repository, '/wear/outfit-favorite', {
      input: recommendationInput,
    })

    await user.selectOptions(
      await screen.findByRole('combobox', { name: '교통수단' }),
      transportId,
    )
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({ transportModeId: transportId }),
    )
  })

  it.each([
    ['Car', 'transport-car'],
    ['Subway', 'transport-subway'],
    ['Bus', 'transport-bus'],
  ])('preserves existing %s edit behavior', async (_label, transportId) => {
    const user = userEvent.setup()
    const repository = await repositoryWithApprovedTransportModes()
    const updateWearLog = vi.spyOn(repository, 'updateWearLog')
    renderWearLogRoute(repository, '/records/log-3/edit')

    await user.selectOptions(
      await screen.findByRole('combobox', { name: '교통수단' }),
      transportId,
    )
    await user.click(screen.getByRole('button', { name: '수정 저장' }))

    expect(updateWearLog).toHaveBeenCalledWith(
      'log-3',
      expect.objectContaining({ transportModeId: transportId }),
    )
  })
})

describe('WearLogPage HVAC observation', () => {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
  })

  it('starts at off with no intensity and saves that explicit observation', async () => {
    const user = userEvent.setup()
    const repository = new DemoRepository()
    const createWearLog = vi.spyOn(repository, 'createWearLog')
    renderWearLogRoute(repository, '/wear/outfit-favorite', {
      input: recommendationInput,
    })

    const mode = await screen.findByRole('combobox', { name: '냉난방' })
    const intensity = screen.getByRole('combobox', { name: '강도' })
    expect(mode).toHaveValue('off')
    expect(intensity).toBeDisabled()
    expect(
      screen.queryByRole('textbox', { name: 'HVAC 메모' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '메모' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({
        observedHvacMode: 'off',
        observedHvacIntensity: null,
      }),
    )
  })

  it('defaults cooling to normal and saves a manually selected strong observation', async () => {
    const user = userEvent.setup()
    const repository = new DemoRepository()
    const createWearLog = vi.spyOn(repository, 'createWearLog')
    renderWearLogRoute(repository, '/wear/outfit-favorite', {
      input: recommendationInput,
    })

    await user.selectOptions(
      await screen.findByRole('combobox', { name: '냉난방' }),
      'cooling',
    )
    const intensity = screen.getByRole('combobox', { name: '강도' })
    expect(intensity).toHaveValue('normal')
    await user.selectOptions(intensity, 'strong')
    await user.click(screen.getByRole('button', { name: '착용 기록 저장' }))

    expect(createWearLog).toHaveBeenCalledWith(
      expect.objectContaining({
        observedHvacMode: 'cooling',
        observedHvacIntensity: 'strong',
      }),
    )
  })
})
