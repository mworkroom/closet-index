import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DataProvider } from '../context/DataContext'
import { SeasonScopeProvider } from '../context/SeasonScopeContext'
import { demoData } from '../data/demo-data'
import { DemoRepository } from '../data/demo-repository'
import { formatMonthDayYear } from '../lib/date'
import { getItemStats, getOutfitStats, outfitLabel } from '../lib/outfits'
import { COLOR_CATEGORIES } from '../lib/types'
import { CalendarPage } from './CalendarPage'
import { ClosetPage } from './ClosetPage'
import { ItemDetailPage } from './ItemDetailPage'
import { LookbookPage } from './LookbookPage'
import { OutfitDetailPage } from './OutfitDetailPage'

function renderRoute(path: string, routePath: string, element: React.ReactNode) {
  const repository = new DemoRepository()
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SeasonScopeProvider>
        <DataProvider repository={repository}>
          <Routes>
            <Route path={routePath} element={element} />
          </Routes>
        </DataProvider>
      </SeasonScopeProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
})

describe('Phase 1B screen visuals', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('LOOKBOOK에서 이미지·fallback 카드를 3열 grid에 함께 표시한다', async () => {
    renderRoute('/lookbook', '/lookbook', <LookbookPage />)

    await screen.findByRole('link', { name: /가볍게 걷는 날/ })
    const grid = document.querySelector<HTMLElement>('.outfit-grid')
    expect(grid).toBeInTheDocument()
    expect(within(grid!).getAllByRole('link')).toHaveLength(5)
    expect(
      within(grid!)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/outfits/outfit-summer',
      '/outfits/outfit-favorite',
      '/outfits/outfit-skirt',
      '/outfits/outfit-layered',
      '/outfits/outfit-unrated',
    ])
    const favoriteOutfit = demoData.outfits.find(
      (outfit) => outfit.id === 'outfit-favorite',
    )
    if (!favoriteOutfit) throw new Error('outfit fixture missing')
    const favoriteStats = getOutfitStats(
      favoriteOutfit.id,
      demoData.wearLogs,
    )
    const favoriteLink = within(grid!).getByRole('link', {
      name: `${outfitLabel(favoriteOutfit, demoData.items)} 착장 상세 보기`,
    })
    expect(within(favoriteLink).queryByRole('heading')).not.toBeInTheDocument()
    expect(
      within(favoriteLink).getByText(`착용 ${favoriteStats.wearCount}회`),
    ).toBeInTheDocument()
    expect(
      within(favoriteLink).getByText(
        favoriteStats.lastWornOn
          ? `최근 ${formatMonthDayYear(favoriteStats.lastWornOn)}`
          : '최근 기록 없음',
      ),
    ).toBeInTheDocument()
    expect(
      within(grid!).getByRole('img', {
        name: '블루 가디건 + 아이보리 니트 + 블랙 팬츠 외 1개 조정 가능한 착장 미리보기',
      }),
    ).toBeInTheDocument()
    expect(
      within(grid!).getByRole('img', {
        name: '가볍게 걷는 날 조정 가능한 착장 미리보기',
      }),
    ).toBeInTheDocument()
  })

  it('LOOKBOOK의 Unworn 필터는 착용 기록이 0회인 Outfit만 표시한다', async () => {
    const user = userEvent.setup()
    renderRoute('/lookbook', '/lookbook', <LookbookPage />)

    await screen.findByRole('heading', { name: '착장' })
    expect(screen.queryByText('최근 90일 미착용')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Unworn' }))

    const grid = document.querySelector<HTMLElement>('.outfit-grid')
    expect(grid).toBeInTheDocument()
    const links = within(grid!).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    links.forEach((link) => {
      const outfitId = link.getAttribute('href')?.replace('/outfits/', '')
      expect(getOutfitStats(outfitId ?? '', demoData.wearLogs).wearCount).toBe(0)
    })
    expect(
      within(grid!).queryByRole('link', {
        name: /블루 가디건.*착장 상세 보기/,
      }),
    ).not.toBeInTheDocument()
  })

  it('CLOSET 행에서 cutout과 스와치 fallback을 함께 유지한다', async () => {
    const user = userEvent.setup()
    renderRoute('/closet', '/closet', <ClosetPage />)

    const cardiganLink = await screen.findByRole('link', {
      name: /블루 가디건/,
    })
    await user.click(screen.getByRole('checkbox', { name: 'Tshirts-inner 포함' }))
    const knitLink = screen.getByRole('link', { name: /아이보리 니트/ })
    const grid = document.querySelector<HTMLElement>('.item-grid')
    const cardigan = demoData.items.find((item) => item.id === 'item-cardigan')
    if (!cardigan) throw new Error('item fixture missing')
    const cardiganStats = getItemStats(
      cardigan.id,
      demoData.outfits,
      demoData.wearLogs,
    )

    expect(grid).toBeInTheDocument()
    expect(within(grid!).getAllByRole('link')).toHaveLength(
      demoData.items.filter((item) => item.status === 'active').length,
    )
    expect(within(cardiganLink).queryByText(cardigan.name)).not.toBeInTheDocument()
    expect(
      within(cardiganLink).getByText(`착용 ${cardiganStats.wearCount}회`),
    ).toBeInTheDocument()
    expect(
      within(cardiganLink).getByText(
        cardiganStats.lastWornOn
          ? `최근 ${formatMonthDayYear(cardiganStats.lastWornOn)}`
          : '최근 기록 없음',
      ),
    ).toBeInTheDocument()
    expect(
      within(cardiganLink).getByRole('img', {
        name: '블루 가디건 아이템 이미지',
      }),
    ).toBeInTheDocument()
    expect(
      within(knitLink).getByRole('img', { name: 'Ivory 색상' }),
    ).toBeInTheDocument()
  })

  it('CLOSET 색상 필터는 공통 COLOR_CATEGORIES와 실제 Item 결과를 사용한다', async () => {
    const user = userEvent.setup()
    renderRoute('/closet', '/closet', <ClosetPage />)

    const colorSelect = await screen.findByRole('combobox', { name: '색상' })
    expect(
      [...colorSelect.querySelectorAll('option')].map((option) => option.value),
    ).toEqual(['', ...COLOR_CATEGORIES])

    await user.selectOptions(colorSelect, 'Ivory')

    const grid = document.querySelector<HTMLElement>('.item-grid')
    expect(grid).toBeInTheDocument()
    expect(within(grid!).getAllByRole('link')).toHaveLength(2)
    expect(
      within(grid!).getByRole('link', { name: /아이보리 니트/ }),
    ).toBeInTheDocument()
    expect(
      within(grid!).getByRole('link', { name: /화이트 스니커즈/ }),
    ).toBeInTheDocument()
  })

  it('CLOSET의 Unworn 필터는 어떤 Outfit에서도 입지 않은 Item만 표시한다', async () => {
    const user = userEvent.setup()
    const unwornItem = {
      ...demoData.items[0],
      id: 'item-unworn',
      name: '미착용 테스트 Item',
      status: 'active',
      discardedOn: null,
      seasons: [],
      acquiredOn: null,
    }
    window.localStorage.setItem(
      'closet-index-demo-data-v3',
      JSON.stringify({
        ...demoData,
        items: [...demoData.items, unwornItem],
      }),
    )
    renderRoute('/closet', '/closet', <ClosetPage />)

    await screen.findByRole('heading', { name: '아이템' })
    await user.click(screen.getByRole('checkbox', { name: 'Unworn' }))

    const grid = document.querySelector<HTMLElement>('.item-grid')
    expect(grid).toBeInTheDocument()
    const links = within(grid!).getAllByRole('link')
    expect(links).toHaveLength(2)
    const testItemLink = within(grid!).getByRole('link', {
      name: '미착용 테스트 Item 아이템 상세 보기, 구매 상태 구매 전',
    })
    const itemVisual = testItemLink.querySelector('.item-card__visual')
    const badge = within(testItemLink).getByText('구매 전')
    expect(itemVisual).toBeInTheDocument()
    expect(itemVisual).toContainElement(badge)
    expect(within(testItemLink).getByText('착용 0회')).toBeInTheDocument()
    expect(within(testItemLink).getByText('최근 기록 없음')).toBeInTheDocument()
    links.forEach((link) => {
      const itemId = link.getAttribute('href')?.replace('/closet/', '')
      expect(
        getItemStats(itemId ?? '', demoData.outfits, demoData.wearLogs)
          .wearCount,
      ).toBe(0)
    })
    expect(
      within(grid!).queryByRole('link', { name: /블루 가디건/ }),
    ).not.toBeInTheDocument()
  })

  it('Item 상세에서 큰 cutout과 기존 속성을 함께 표시한다', async () => {
    renderRoute(
      '/closet/item-cardigan',
      '/closet/:itemId',
      <ItemDetailPage />,
    )

    const image = await screen.findByRole('img', {
      name: '블루 가디건 아이템 이미지',
    })
    expect(image.closest('.item-visual--detail')).toBeInTheDocument()
    const basicInfo = screen.getByLabelText('아이템 기본 정보')
    expect(within(basicInfo).getByText('Outer-Cardigan')).toBeInTheDocument()
    expect(within(basicInfo).getByText('착용 온도')).toBeInTheDocument()
    expect(within(basicInfo).getByText('18 ~ 20°C')).toBeInTheDocument()
    expect(within(basicInfo).queryByText('색상 카테고리')).not.toBeInTheDocument()
    expect(within(basicInfo).getByText('사용 중')).toBeInTheDocument()
    expect(screen.queryByText('#6F8FAF')).not.toBeInTheDocument()

    const usageInfo = screen.getByLabelText('아이템 사용 정보')
    expect(within(usageInfo).getByText('7/1/26')).toBeInTheDocument()
    expect(within(usageInfo).getByText('착용 횟수')).toBeInTheDocument()
    expect(within(usageInfo).getByText('마지막 착용')).toBeInTheDocument()

    const actions = screen.getByRole('navigation', { name: 'Item 작업' })
    expect(
      within(actions).getByRole('link', { name: '새 착장 만들기' }),
    ).toHaveAttribute('href', '/outfits/new?item=item-cardigan')
    expect(
      within(actions).getByRole('link', { name: '정보 수정' }),
    ).toHaveAttribute('href', '/closet/item-cardigan/edit')
    expect(
      usageInfo.compareDocumentPosition(actions) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(document.querySelector('.topbar__action')).toBeNull()

    const includedSection = screen
      .getByRole('heading', { name: '포함된 Outfit' })
      .closest('.section')
    expect(includedSection).not.toBeNull()
    const includedGrid =
      includedSection?.querySelector<HTMLElement>('.outfit-grid')
    expect(includedGrid).toBeInTheDocument()
    expect(
      within(includedGrid!).getAllByRole('link').every((link) =>
        link.classList.contains('outfit-card--grid'),
      ),
    ).toBe(true)
  })

  it('Item 상세의 색상 자리에는 OK 횟수 없이 착용 온도 범위만 표시한다', async () => {
    renderRoute('/closet/item-tee', '/closet/:itemId', <ItemDetailPage />)

    await screen.findByRole('heading', { name: '네이비 티셔츠' })
    const basicInfo = screen.getByLabelText('아이템 기본 정보')
    expect(within(basicInfo).getByText('착용 온도')).toBeInTheDocument()
    expect(within(basicInfo).getByText('26°C')).toBeInTheDocument()
    expect(within(basicInfo).queryByText(/OK 관측/)).not.toBeInTheDocument()
    expect(within(basicInfo).queryByText('색상 카테고리')).not.toBeInTheDocument()
  })

  it('Item 상세의 포함 Outfit을 최근 순으로 9개씩 더 보여준다', async () => {
    const user = userEvent.setup()
    const extraOutfits = Array.from({ length: 10 }, (_, index) => ({
      id: `included-${index}`,
      displayName: `추가 착장 ${index}`,
      rating: null,
      itemIds: ['item-cardigan', 'item-knit'],
    }))
    const extraLogs = extraOutfits.map((outfit, index) => ({
      ...demoData.wearLogs[0],
      id: `included-log-${index}`,
      outfitId: outfit.id,
      wornOn: `2026-07-${String(index + 1).padStart(2, '0')}`,
      submissionToken: `included-token-${index}`,
    }))
    window.localStorage.setItem(
      'closet-index-demo-data-v3',
      JSON.stringify({
        ...demoData,
        outfits: [...demoData.outfits, ...extraOutfits],
        wearLogs: [...demoData.wearLogs, ...extraLogs],
      }),
    )

    renderRoute(
      '/closet/item-cardigan',
      '/closet/:itemId',
      <ItemDetailPage />,
    )

    const includedHeading = await screen.findByRole('heading', {
      name: '포함된 Outfit',
    })
    const includedSection =
      includedHeading.closest<HTMLElement>('.section')
    if (!includedSection) throw new Error('included Outfit section missing')

    const initialLinks = within(includedSection).getAllByRole('link')
    expect(initialLinks).toHaveLength(9)
    expect(initialLinks[0]).toHaveAccessibleName('추가 착장 9 착장 상세 보기')
    await user.click(
      within(includedSection).getByRole('button', {
        name: '더보기 (9/13)',
      }),
    )
    expect(within(includedSection).getAllByRole('link')).toHaveLength(13)
    expect(
      within(includedSection).queryByRole('button', { name: /더보기/ }),
    ).not.toBeInTheDocument()
  })

  it('Outfit 상세에서 실시간 조합 hero와 구성 Item thumbnail을 표시한다', async () => {
    renderRoute(
      '/outfits/outfit-favorite',
      '/outfits/:outfitId',
      <OutfitDetailPage />,
    )

    await screen.findByRole('heading', { name: '착장 상세' })
    const hero = document.querySelector<HTMLElement>('.identity-card--outfit')
    if (!hero) throw new Error('Outfit hero missing')
    const preview = within(hero).getByRole('img', {
      name: '블루 가디건 + 아이보리 니트 + 블랙 팬츠 외 1개 조정 가능한 착장 미리보기',
    })
    expect(
      screen.getByRole('heading', { name: '착장 상세' }),
    ).toHaveClass('sr-only')
    expect(
      screen.queryByRole('heading', {
        name: '블루 가디건 + 아이보리 니트 + 블랙 팬츠 외 1개',
      }),
    ).not.toBeInTheDocument()
    expect(preview.closest('.outfit-visual--hero')).toBeInTheDocument()
    const cardiganLink = screen.getByRole('link', { name: /블루 가디건/ })
    expect(
      within(cardiganLink).getByRole('img', {
        name: '블루 가디건 아이템 이미지',
      }),
    ).toBeInTheDocument()

    const knitLink = screen.getByRole('link', { name: /아이보리 니트/ })
    expect(
      within(knitLink).getByRole('img', { name: 'Ivory 색상' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('비 해당 없음')).toHaveLength(2)
    expect(screen.getByText('걷기 해당 없음')).toBeInTheDocument()
    expect(screen.getByText('걷기 해당')).toBeInTheDocument()
    expect(screen.queryByText(/미지정/)).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '착용 기록' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: '착용 근거' }),
    ).not.toBeInTheDocument()
  })

  it('착용 기록에서 입력 출처를 숨기고 교통수단별 아이콘을 표시한다', async () => {
    const baseLog = demoData.wearLogs[0]
    window.localStorage.setItem(
      'closet-index-demo-data-v3',
      JSON.stringify({
        ...demoData,
        wearLogs: [
          ...demoData.wearLogs,
          {
            ...baseLog,
            id: 'transport-walk-log',
            wornOn: '2026-07-01',
            transportModeId: 'transport-walk',
            submissionToken: 'transport-walk-token',
          },
          {
            ...baseLog,
            id: 'transport-car-log',
            wornOn: '2026-07-02',
            transportModeId: 'transport-car',
            submissionToken: 'transport-car-token',
          },
          {
            ...baseLog,
            id: 'transport-bus-log',
            wornOn: '2026-07-03',
            transportModeId: 'transport-bus',
            submissionToken: 'transport-bus-token',
          },
        ],
      }),
    )

    renderRoute(
      '/outfits/outfit-favorite',
      '/outfits/:outfitId',
      <OutfitDetailPage />,
    )

    await screen.findByRole('heading', { name: '착용 기록' })
    expect(screen.queryByText(/입력 출처/)).not.toBeInTheDocument()

    const expectedIcons = [
      ['도보', '.lucide-footprints'],
      ['차', '.lucide-car-front'],
      ['버스', '.lucide-bus-front'],
      ['지하철', '.lucide-train-front'],
    ] as const

    for (const [transport, iconSelector] of expectedIcons) {
      const transportLabels = screen.getAllByText(transport)
      expect(
        transportLabels.every((label) =>
          label.closest('span')?.querySelector(iconSelector),
        ),
      ).toBe(true)
    }
  })

  it('Calendar는 저장 preview가 없어도 Outfit thumbnail을 표시한다', async () => {
    const { unmount } = renderRoute(
      '/calendar?date=2026-05-03',
      '/calendar',
      <CalendarPage />,
    )

    await screen.findByRole('grid', { name: 'May 2026' })
    expect(document.querySelectorAll('.calendar-outfit-visual')).toHaveLength(1)
    expect(
      screen.getByRole('link', {
        name: /for Sunday, May 3, 2026/,
      }),
    ).toHaveAttribute('href', '/outfits/outfit-favorite')
    expect(
      screen.getByRole('img', {
        name: '블루 가디건 + 아이보리 니트 + 블랙 팬츠 외 1개 조정 가능한 착장 미리보기',
      }),
    ).toBeInTheDocument()

    unmount()
    renderRoute(
      '/calendar?date=2026-06-18',
      '/calendar',
      <CalendarPage />,
    )

    await screen.findByRole('grid', { name: 'June 2026' })
    expect(document.querySelector('.calendar-outfit-visual')).toBeInTheDocument()
    expect(
      screen.getByRole('img', {
        name: '가볍게 걷는 날 조정 가능한 착장 미리보기',
      }),
    ).toBeInTheDocument()
  })
})
