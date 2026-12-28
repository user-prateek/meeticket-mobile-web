import guidedWalksIcon from '../../../assets/deccanwood/icons/guided-walks.png'
import safariRidesIcon from '../../../assets/deccanwood/icons/safari-rides.png'
import watchTowerIcon from '../../../assets/deccanwood/icons/watch-tower.png'
import lakeViewIcon from '../../../assets/deccanwood/icons/lake-view.png'
import cafeteriaIcon from '../../../assets/deccanwood/icons/cafeteria.png'
import natureTrailsIcon from '../../../assets/deccanwood/icons/nature-trails.png'
import cottageInfoIcon from '../../../assets/deccanwood/icons/cottage-info.png'
import cancellationPolicyIcon from '../../../assets/deccanwood/icons/cancellation-policy.png'
import termsIcon from '../../../assets/deccanwood/icons/terms.png'

function TintIcon({ src, size = 26, alt = '' }) {
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      className="dw-pkg__tint-icon"
      draggable={false}
    />
  )
}

export function GuidedWalksIcon({ size = 26 }) {
  return <TintIcon src={guidedWalksIcon} size={size} alt="" />
}

export function SafariRidesIcon({ size = 26 }) {
  return <TintIcon src={safariRidesIcon} size={size} alt="" />
}

export function WatchTowerIcon({ size = 26 }) {
  return <TintIcon src={watchTowerIcon} size={size} alt="" />
}

export function LakeViewIcon({ size = 26 }) {
  return <TintIcon src={lakeViewIcon} size={size} alt="" />
}

export function CafeteriaIcon({ size = 26 }) {
  return <TintIcon src={cafeteriaIcon} size={size} alt="" />
}

export function NatureTrailsIcon({ size = 26 }) {
  return <TintIcon src={natureTrailsIcon} size={size} alt="" />
}

export function CottageInfoIcon({ size = 20 }) {
  return <TintIcon src={cottageInfoIcon} size={size} alt="" />
}

export function PolicyIcon({ size = 20 }) {
  return <TintIcon src={cancellationPolicyIcon} size={size} alt="" />
}

export function TermsIcon({ size = 20 }) {
  return <TintIcon src={termsIcon} size={size} alt="" />
}

const AMENITY_ICON_MAP = {
  'guided-walks': GuidedWalksIcon,
  safari: SafariRidesIcon,
  'watch-tower': WatchTowerIcon,
  'lake-view': LakeViewIcon,
  cafeteria: CafeteriaIcon,
  'nature-trails': NatureTrailsIcon,
}

export function AmenityIcon({ id, size = 26 }) {
  const Icon = AMENITY_ICON_MAP[id] || NatureTrailsIcon
  return <Icon size={size} />
}
