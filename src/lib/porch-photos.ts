export const porchPhotoSizes = '(min-width: 1200px) 610px, (min-width: 768px) 50vw, 92vw'

export const porchPhotos = [
  { name: 'craftsman', alt: 'Two green beer cans on a Craftsman porch railing beneath autumn maple leaves', position: '50% 73%' },
  { name: 'double-wide', alt: 'A 40-ounce malt liquor bottle on an old washer beside a banjo on a double-wide porch', position: '60% 54%' },
  { name: 'mansion', alt: 'A butler presenting a green beer can on a silver tray outside a mansion', position: '50% 47%' },
  { name: 'lakeside', alt: 'A green beer can on a cedar deck railing overlooking a misty lake', position: '50% 67%' },
  { name: 'airstream', alt: 'A green beer can and lantern on a picnic table outside a vintage Airstream', position: '50% 75%' },
  { name: 'brownstone', alt: 'A green beer can on the stone railing of a brownstone stoop after rain', position: '50% 69%' },
]

export function porchPhotoSources(name: string) {
  const base = `/images/porches/${name}`
  return { src: `${base}-500.webp`, srcset: `${base}-320.webp 320w, ${base}-500.webp 500w` }
}
