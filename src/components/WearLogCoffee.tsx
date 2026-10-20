import { Coffee } from 'lucide-react'
import { coffeeLabels, type CoffeeChoice } from '../lib/types'

export function WearLogCoffee({ coffee }: { coffee?: CoffeeChoice }) {
  if (coffee !== 'iced' && coffee !== 'hot') return null

  return (
    <span className="wear-log-coffee" aria-label={`커피 ${coffeeLabels[coffee]}`}>
      <Coffee size={15} aria-hidden="true" />
      {coffeeLabels[coffee]}
    </span>
  )
}
