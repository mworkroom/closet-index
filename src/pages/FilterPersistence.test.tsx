import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { DataProvider } from '../context/DataContext'
import { SeasonScopeProvider } from '../context/SeasonScopeContext'
import { demoData } from '../data/demo-data'
import { DemoRepository } from '../data/demo-repository'
import { ClosetPage } from './ClosetPage'
import { HomePage } from './HomePage'

function renderCloset() {
  return render(
    <MemoryRouter>
      <SeasonScopeProvider>
        <DataProvider repository={new DemoRepository()}>
          <ClosetPage />
        </DataProvider>
      </SeasonScopeProvider>
    </MemoryRouter>,
  )
}

function renderHome() {
  return render(
    <MemoryRouter>
      <SeasonScopeProvider>
        <DataProvider repository={new DemoRepository()}>
          <HomePage />
        </DataProvider>
      </SeasonScopeProvider>
    </MemoryRouter>,
  )
}

describe('section filter persistence', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('iPhone에서 화면이 다시 만들어져도 Closet 카테고리를 복원한다', async () => {
    const user = userEvent.setup()
    const first = renderCloset()
    const category = await screen.findByRole('combobox', { name: '카테고리' })

    await user.selectOptions(category, 'top')
    expect(category).toHaveValue('top')
    expect(
      screen.queryByRole('link', {
        name: '네이비 티셔츠 아이템 상세 보기',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: '아이보리 니트 아이템 상세 보기',
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', {
        name: '블루 가디건 아이템 상세 보기',
      }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Unworn' }))
    expect(screen.getByRole('checkbox', { name: 'Unworn' })).toBeChecked()

    first.unmount()
    renderCloset()

    expect(
      await screen.findByRole('combobox', { name: '카테고리' }),
    ).toHaveValue('top')
    expect(screen.getByRole('checkbox', { name: 'Unworn' })).toBeChecked()
  })

  it('Tshirts-inner는 기본 제외하고 포함 선택과 복원, 초기화를 지원한다', async () => {
    const user = userEvent.setup()
    // 새 옵션이 없던 기존 필터도 기본 제외로 읽는다.
    window.localStorage.setItem(
      'closet-index:closet-filters:v2',
      JSON.stringify({ categoryGroup: 'top' }),
    )
    const first = renderCloset()
    await screen.findByRole('link', { name: /아이보리 니트 아이템 상세 보기/ })
    const include = screen.getByRole('checkbox', { name: 'Tshirts-inner 포함' })
    expect(include).not.toBeChecked()
    expect(screen.queryByRole('link', { name: /네이비 티셔츠 아이템 상세 보기/ })).not.toBeInTheDocument()

    await user.click(include)
    expect(await screen.findByRole('link', { name: /네이비 티셔츠 아이템 상세 보기/ })).toBeInTheDocument()
    first.unmount()
    renderCloset()
    expect(await screen.findByRole('checkbox', { name: 'Tshirts-inner 포함' })).toBeChecked()
    expect(await screen.findByRole('link', { name: /네이비 티셔츠 아이템 상세 보기/ })).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Tshirts-inner 포함' }))
    expect(screen.queryByRole('link', { name: /네이비 티셔츠 아이템 상세 보기/ })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: '카테고리' }), '')
    expect(screen.queryByRole('link', { name: /네이비 티셔츠 아이템 상세 보기/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Tshirts-inner 포함' }))
    await user.type(screen.getByRole('searchbox', { name: '아이템 검색' }), '없는 아이템')
    await user.click(screen.getByRole('button', { name: '필터 초기화' }))
    expect(screen.getByRole('checkbox', { name: 'Tshirts-inner 포함' })).not.toBeChecked()
    expect(screen.queryByRole('link', { name: /네이비 티셔츠 아이템 상세 보기/ })).not.toBeInTheDocument()
  })

  it('Closet에서 Made Item만 거르고 선택 상태를 복원한다', async () => {
    const user = userEvent.setup()
    const template = demoData.items.find((item) => item.status === 'active')
    if (!template) throw new Error('item fixture missing')
    window.localStorage.setItem(
      'closet-index-demo-data-v3',
      JSON.stringify({
        ...demoData,
        items: [
          ...demoData.items,
          {
            ...template,
            id: 'made-filter-item',
            name: '직접 만든 가디건',
            category: 'Outer-Cardigan-made',
            status: 'active',
            discardedOn: null,
          },
        ],
      }),
    )

    const first = renderCloset()
    const made = await screen.findByRole('checkbox', { name: 'Made' })
    await user.click(made)

    expect(made).toBeChecked()
    expect(
      screen.getByRole('link', {
        name: '직접 만든 가디건 아이템 상세 보기, 관리 상태 점검',
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', {
        name: '블루 가디건 아이템 상세 보기',
      }),
    ).not.toBeInTheDocument()

    first.unmount()
    renderCloset()

    expect(await screen.findByRole('checkbox', { name: 'Made' })).toBeChecked()
  })

  it('Closet에서 구매일이 없는 Wish Item만 거르고 선택 상태를 복원한다', async () => {
    const user = userEvent.setup()
    const template = demoData.items.find((item) => item.status === 'active')
    if (!template) throw new Error('item fixture missing')
    window.localStorage.setItem(
      'closet-index-demo-data-v3',
      JSON.stringify({
        ...demoData,
        items: [
          ...demoData.items,
          {
            ...template,
            id: 'wish-filter-item',
            name: '구매 전 베스트',
            acquiredOn: null,
            status: 'active',
            discardedOn: null,
          },
        ],
      }),
    )

    const first = renderCloset()
    const wish = await screen.findByRole('checkbox', { name: 'Wish' })
    await user.click(wish)

    expect(wish).toBeChecked()
    expect(
      screen.getByRole('link', {
        name: '구매 전 베스트 아이템 상세 보기, 구매 상태 구매 전',
      }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', {
        name: '블루 가디건 아이템 상세 보기',
      }),
    ).not.toBeInTheDocument()

    first.unmount()
    renderCloset()

    expect(await screen.findByRole('checkbox', { name: 'Wish' })).toBeChecked()
  })

  it('이전 날짜의 HOME 조건은 복원하지 않는다', async () => {
    window.localStorage.setItem(
      'closet-index:home-weather:v3',
      JSON.stringify({
        savedOn: '2000-01-01',
        state: {
          tempOut: '13',
          submitted: {
            tempOut: 13,
            tempBack: null,
            rainCondition: 'no',
            longWalkCondition: 'no',
            placeId: null,
            transportModeId: null,
          },
        },
      }),
    )

    renderHome()

    expect(
      await screen.findByRole('spinbutton', { name: /출발 온도/ }),
    ).toHaveValue(20)
    expect(
      screen.queryByRole('heading', { name: '추천 착장' }),
    ).not.toBeInTheDocument()
  })
})
