import { useId, useState } from 'react'
import { stickers } from '@/lib/social'
import { X } from 'lucide-react'

const packs = {
  Spark: stickers,
  Arcade: ['Level up', 'Clutch', 'Respawn', 'Ready', 'Victory', 'Rage quit'],
  Dev: ['Ship it', 'Debugging', 'Compiled', '404', 'Coffee run', 'AFK'],
  Paws: ['Hugs', 'Side eye', 'Sleepy', 'Oops', 'Crying', 'Hype'],
}
export function StickerTray({
  send,
  close,
}: {
  send: (s: string) => void
  close: () => void
}) {
  const [pack, choose] = useState<keyof typeof packs>('Spark')
  return (
    <section
      className="stickers"
      aria-label="FuZion stickers"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <header>
        <strong>FuZion stickers</strong>
        <button aria-label="Close stickers" onClick={close}>
          <X />
        </button>
      </header>
      <div className="packs">
        {(Object.keys(packs) as (keyof typeof packs)[]).map((name) => (
          <button
            key={name}
            aria-pressed={name === pack}
            onClick={() => choose(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {packs[pack].map((s) => (
        <button
          key={s}
          className="stickerChoice"
          aria-label={s}
          onClick={() => send(s)}
        >
          <Spark mood={s} />
          {s}
        </button>
      ))}
    </section>
  )
}

// Spark, FuZion's little comet. All expressions share one silhouette.
export function Spark({ mood = 'Hello' }: { mood?: string }) {
  const i = Math.max(
    0,
    stickers.findIndex((s) => s === mood),
  )
  const id = useId().replace(/:/g, '')
  for (const pack of ['Arcade', 'Dev', 'Paws'] as const) {
    const index = packs[pack].indexOf(mood)
    if (index >= 0) return <Collectible pack={pack} name={mood} n={index} />
  }
  const color = [
    '#6741f7',
    '#ec368a',
    '#06a29d',
    '#f37a26',
    '#287be8',
    '#743ddb',
  ][i]
  return (
    <svg role="img" aria-label={'Spark: ' + mood} viewBox="0 0 200 190">
      <defs>
        <linearGradient id={id} x2=".28" y2="1">
          <stop
            stopColor={
              [
                '#b7a6ff',
                '#ffc2db',
                '#9ffbec',
                '#ffe584',
                '#8dfaff',
                '#ef9dff',
              ][i]
            }
          />
          <stop offset=".8" stopColor={color} />
        </linearGradient>
      </defs>
      <g
        stroke="#fff"
        strokeWidth="6"
        strokeLinejoin="round"
        fill={'url(#' + id + ')'}
      >
        <path d="M40 86Q38 46 85 43L128 9L118 39L163 22L146 57Q177 81 156 132Q145 161 107 159L68 177L73 155Q32 150 40 86Z" />
        <ellipse
          cx="33"
          cy="124"
          rx="15"
          ry="22"
          transform="rotate(32 33 124)"
        />
        <ellipse
          cx="167"
          cy={i === 0 ? 78 : 130}
          rx="15"
          ry="22"
          transform={i === 0 ? 'rotate(22 167 78)' : 'rotate(-33 167 130)'}
        />
      </g>
      <rect
        x="49"
        y="68"
        width="102"
        height="69"
        rx="34"
        fill="#15143b"
        stroke="#ffffff55"
        strokeWidth="3"
      />
      {i === 1 ? (
        [78, 122].map((x) => (
          <path
            key={x}
            transform={'translate(' + x + ' 95)'}
            fill="#ff6c9f"
            d="M0 13L-12 0C-18-11 -6-15 0-8C6-15 18-11 12 0Z"
          />
        ))
      ) : i === 5 ? (
        <path d="M52 86H148L139 107H112L100 93L89 107H62Z" fill="#98fffd" />
      ) : i === 3 || i === 2 ? (
        <path
          d="M69 99L79 88L88 99M112 99L121 88L131 99"
          stroke="#81fff5"
          strokeLinecap="round"
          strokeWidth="6"
          fill="none"
        />
      ) : (
        [79, 121].map((x) => (
          <rect
            key={x}
            x={x - 6}
            y="84"
            width="12"
            height="20"
            rx="6"
            fill="#91fffa"
          />
        ))
      )}
      <path
        d="M64 112h9m54 0h9"
        stroke="#ff78ac"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {i === 4 ? (
        <circle cx="100" cy="117" r="7" fill="#fff" />
      ) : (
        <path
          d={
            i === 3 ? 'M86 111H114Q100 140 86 111Z' : 'M90 113Q100 125 110 113'
          }
          stroke="#fff"
          fill={i === 3 ? '#fa548e' : 'none'}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
      <path
        d="M33 24L38 39L53 44L38 49L33 64L28 49L13 44L28 39Z"
        fill="#ffde68"
      />
      {i === 2 && (
        <text
          x="102"
          y="172"
          textAnchor="middle"
          fontWeight="900"
          fontSize="46"
          stroke="#24234f"
          strokeWidth="7"
          paintOrder="stroke"
          fill="white"
        >
          GG
        </text>
      )}
      {i === 0 && (
        <path
          d="M174 40l6-12m4 23 11-6"
          stroke="#ffda66"
          strokeLinecap="round"
          strokeWidth="6"
        />
      )}
    </svg>
  )
}

const arcade = [
  'M100 21L169 90H132V134H68V90H31Z',
  'M160 18L151 67L97 119L114 137L98 152L78 131L54 155L33 135L57 110L37 90L52 74L72 94L124 34Z',
  'M53 35H83V50H116V35H147V49H165V100H149V117H132V133H116V148H83V134H67V118H51V100H35V50H53Z',
  'M50 48Q67 39 80 53H120Q138 39 151 49L172 112Q175 147 147 136L127 112H73L51 136Q20 147 28 112Z',
  'M38 36H162L155 74Q149 99 115 106V126H139V145H61V126H85V106Q51 98 45 74Z',
  'M117 12L40 91H86L68 149L161 62H112Z',
]
function Collectible({
  pack,
  name,
  n,
}: {
  pack: string
  name: string
  n: number
}) {
  const color = [
    '#58f2bd',
    '#97b7ff',
    '#ff759c',
    '#d19aff',
    '#ffd153',
    '#ff915d',
  ][n]
  const ink = '#201b46'
  return (
    <svg
      role="img"
      viewBox="0 0 200 190"
      aria-label={name}
      fill={color}
      stroke={ink}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="6"
    >
      <g transform={`rotate(${[-6, 6, -4, 4, -6, 5][n]} 100 95)`}>
        <path
          stroke="white"
          strokeWidth="4"
          fill="#ffce52"
          d="M24 10L30 26L46 32L30 38L24 54L18 38L2 32L18 26Z M176 112L181 124L193 129L181 134L176 146L171 134L159 129L171 124Z"
        />
        {pack === 'Arcade' ? (
          <>
            <path d={arcade[n]} stroke="white" strokeWidth="16" />
            <path d={arcade[n]} />
            {n === 3 ? (
              <path d="M54 79H80M67 66V92M132 83h2m10-13h2" strokeWidth="9" />
            ) : n === 4 ? (
              <path
                d="M100 42L108 58L127 60L113 73L116 91L100 82L84 91L87 73L73 60L92 58Z"
                fill="white"
                strokeWidth="4"
              />
            ) : (
              <path
                d={
                  [
                    'M66 77l34-34 17 17',
                    'M95 86l42-41',
                    'M50 76V61h15',
                    '',
                    '',
                    'M71 78l28-29',
                  ][n]
                }
                fill="none"
                stroke="white"
                strokeWidth="8"
              />
            )}
          </>
        ) : pack === 'Dev' ? (
          <>
            <path
              d="M50 43H150Q166 43 166 60V122L182 139H18L34 122V60Q34 43 50 43Z"
              stroke="white"
              strokeWidth="16"
            />
            <path d="M100 42V17L131 17" fill="none" />
            <circle cx="136" cy="17" r="10" />
            <rect x="31" y="40" width="138" height="95" rx="21" />
            <rect x="45" y="54" width="110" height="63" rx="12" fill={ink} />
            <text
              x="100"
              y="98"
              fontFamily="monospace"
              fontWeight="900"
              fontSize="34"
              textAnchor="middle"
              stroke="none"
            >
              {['>_', '{!}', '✓', '404', 'c[]', 'zZ'][n]}
            </text>
            <path d="M34 129H166L181 145H19Z" />
            <path d="M79 137H121" strokeWidth="4" />
            <path d="M35 77L18 92V113M165 82L184 67V48" fill="none" />
            <circle cx="18" cy="114" r="10" />
            <circle cx="183" cy="45" r="10" />
          </>
        ) : (
          <>
            <path
              d="M39 70L42 19L79 44Q100 38 122 44L158 19L162 72Q198 151 101 152Q2 151 39 70Z"
              stroke="white"
              strokeWidth="17"
            />
            <path d="M39 70L42 19L79 44Q100 38 122 44L158 19L162 72Q198 151 101 152Q2 151 39 70Z" />
            <path
              d="M51 55V37L65 51M135 51L149 37V55"
              stroke="none"
              fill={ink}
              opacity=".4"
            />
            {[70, 130].map((x) => (
              <g key={x} transform={'translate(' + x + ' 88)'}>
                <ellipse cy="17" rx="13" ry="7" fill="#ff7198" stroke="none" />
                {n === 0 ? (
                  <path
                    d="M0 10L-12-2Q-15-15 0-9Q15-15 12-2Z"
                    fill="#ed326d"
                    strokeWidth="3"
                  />
                ) : n === 3 ? (
                  <circle r="10" fill="white" />
                ) : n === 1 ? (
                  <path d="M-10 -4H10M-6-3V7" />
                ) : (
                  <path
                    d={n === 5 ? 'M-10 4L0-6L10 4' : 'M-10 0Q0 11 10 0'}
                    fill="none"
                  />
                )}
                {n === 4 && (
                  <path d="M-3 8V41" stroke="#8cffff" strokeWidth="12" />
                )}
              </g>
            ))}
            <path
              d="M19 92L42 98M22 114L41 110M181 92L158 98M178 114L159 110"
              strokeWidth="4"
            />
            {n === 3 || n === 5 ? (
              <ellipse
                cx="100"
                cy="114"
                rx={n === 3 ? 5 : 12}
                ry="10"
                fill="#ff4565"
              />
            ) : (
              <path
                d={
                  n === 4
                    ? 'M86 119Q100 103 114 119'
                    : 'M83 109Q91 120 100 108Q109 120 117 109'
                }
                fill="none"
                strokeWidth="5"
              />
            )}
            <ellipse cx="53" cy="137" rx="18" ry="12" />
            <ellipse cx="147" cy="137" rx="18" ry="12" />
          </>
        )}
      </g>
      <text
        x="100"
        y="170"
        fontFamily="Arial,sans-serif"
        fontWeight="900"
        fontSize={name.length > 8 ? 26 : 31}
        textAnchor="middle"
        strokeWidth="10"
        paintOrder="stroke"
        fill="white"
      >
        {name.toUpperCase()}
      </text>
    </svg>
  )
}
