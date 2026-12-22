const NAVY = '#060496'

function Svg({ size = 16, children, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export function ArrowBackIcon({ size = 24, color = '#fff' }) {
  return (
    <Svg size={size}>
      <path
        d="M20 12H5m6-7-7 7 7 7"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

export function PinIcon({ size = 16, color = NAVY }) {
  return (
    <Svg size={size}>
      <path
        fill={color}
        d="M12 2a7 7 0 0 0-7 7c0 5.1 6.1 11.9 6.4 12.2a.8.8 0 0 0 1.2 0C12.9 20.9 19 14.1 19 9a7 7 0 0 0-7-7Zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2Z"
      />
    </Svg>
  )
}

export function ClockIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="12" r="9" stroke={NAVY} strokeWidth="2" />
      <path d="M12 7v5.2l3.3 2" stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function TicketIcon({ size = 16, color = NAVY }) {
  return (
    <Svg size={size}>
      <path
        d="M3 8.2V6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v1.7a2.3 2.3 0 0 0 0 4.6v1.7a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-1.7a2.3 2.3 0 0 0 0-4.6Z"
        transform="translate(0 1.2)"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M10 9.5v1.4m0 2.2v1.4m0 0" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  )
}

export function ExhibitionTentIcon({ size = 24, color = NAVY }) {
  return (
    <Svg size={size}>
      <path
        d="M3 10.5 12 4l9 6.5M5 10.5V19h14v-8.5M3 19h18M9 19v-5.5a3 3 0 0 1 6 0V19M9 10.5V19M15 10.5V19"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

export function CallIcon({ size = 22, color = '#141752' }) {
  return (
    <Svg size={size}>
      <path
        fill={color}
        d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z"
      />
    </Svg>
  )
}

export function ShieldIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <path
        d="M12 3 4.5 6v5.6c0 4.5 3.1 8.2 7.5 9.4 4.4-1.2 7.5-4.9 7.5-9.4V6L12 3Z"
        stroke={NAVY}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="m8.8 12.2 2.4 2.4 4-4.4" stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function DocIcon({ size = 16 }) {
  return (
    <Svg size={size}>
      <path
        d="M6.5 3h7l4.5 4.5V19a2 2 0 0 1-2 2h-9.5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"
        stroke={NAVY}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M8.5 12h7M8.5 15.5h7" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  )
}

export function PhoneIcon({ size = 20 }) {
  return (
    <Svg size={size}>
      <path
        d="M9.5 2.5h-3A1.5 1.5 0 0 0 5 4v13.5A1.5 1.5 0 0 0 6.5 19H10m3.5-16.5h3A1.5 1.5 0 0 1 18 4v6"
        stroke={NAVY}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9 5.5h5" stroke={NAVY} strokeWidth="2.2" strokeLinecap="round" />
      <rect x="11" y="12" width="9" height="9.5" rx="1.8" stroke={NAVY} strokeWidth="2.2" />
      <path d="m13.6 17 1.6 1.6 2.4-2.8" stroke={NAVY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function QrScanIcon({ size = 20, color = NAVY }) {
  return (
    <Svg size={size}>
      <path
        d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="7" y="7" width="4" height="4" rx=".6" stroke={color} strokeWidth="1.7" />
      <rect x="13" y="7" width="4" height="4" rx=".6" stroke={color} strokeWidth="1.7" />
      <rect x="7" y="13" width="4" height="4" rx=".6" stroke={color} strokeWidth="1.7" />
      <path d="M13 13h2v2h-2zM15 15h2v2h-2z" fill={color} />
    </Svg>
  )
}

export function CheckIcon({ size = 24 }) {
  return (
    <Svg size={size}>
      <path d="m5.5 12.8 4.2 4.2 8.8-9.4" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function DownloadIcon({ size = 18 }) {
  return (
    <Svg size={size}>
      <path d="M12 3.5v11m0 0-4.2-4.2M12 14.5l4.2-4.2" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 15.5v3a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-3" stroke={NAVY} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function MapIcon({ size = 18 }) {
  return (
    <Svg size={size}>
      <path
        fill={NAVY}
        d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9a.5.5 0 0 0-.36.48V20.5a.5.5 0 0 0 .5.5l.16-.03L9 18.9l6 2.1 5.64-1.9a.5.5 0 0 0 .36-.48V3.5a.5.5 0 0 0-.5-.5ZM15 19l-6-2.11V5l6 2.11V19Z"
      />
    </Svg>
  )
}
