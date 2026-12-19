import { useState } from 'react'
import { sound } from '@/lib/sound'

export function Companion() {
  const [face, setFace] = useState(0)
  return (
    <button
      type="button"
      className="companion"
      title="Wake Byte"
      aria-label="Change Byte’s expression"
      onClick={() => {
        setFace((face + 1) % 4)
        sound('switch')
      }}
    >
      <svg viewBox="0 0 300 200" aria-hidden="true">
        <defs>
          <linearGradient id="shell" x2=".3" y2="1">
            <stop stopColor="#fff" />
            <stop offset=".64" stopColor="#cbcfff" />
            <stop offset="1" stopColor="#8488d8" />
          </linearGradient>
          <linearGradient id="visor" x2="0" y2="1">
            <stop stopColor="#283568" />
            <stop offset="1" stopColor="#101330" />
          </linearGradient>
        </defs>
        <g stroke="currentColor" strokeWidth="1.4" fill="none">
          <ellipse cx="154" cy="166" rx="88" ry="16" opacity=".28" />
          <ellipse cx="154" cy="166" rx="59" ry="10" opacity=".44" />
          <path
            d="M16 102H35l17-17h28M206 123h25l18-18h31M212 71h18l12-12h29"
            opacity=".45"
          />
          <circle cx="16" cy="102" r="3" />
          <circle cx="280" cy="105" r="3" />
          <circle cx="271" cy="59" r="3" />
        </g>
        <g className="floatByte">
          <g
            transform="rotate(-6 150 100)"
            stroke="#242855"
            strokeWidth="3"
            strokeLinejoin="round"
          >
            <path d="M153 52V28h18" fill="none" />
            <circle cx="175" cy="28" r="7" fill="#59ffe3" />
            <rect
              x="76"
              y="68"
              width="148"
              height="36"
              rx="14"
              fill="#6868dd"
            />
            <path
              d="M112 103h78l-9 30q-4 17-31 17t-31-17Z"
              fill="url(#shell)"
            />
            <rect
              x="89"
              y="42"
              width="122"
              height="78"
              rx="33"
              fill="url(#shell)"
            />
            <rect
              x="99"
              y="52"
              width="97"
              height="57"
              rx="25"
              fill="url(#visor)"
            />
            <ellipse
              cx="101"
              cy="132"
              rx="12"
              ry="20"
              fill="url(#shell)"
              transform="rotate(40 101 132)"
            />
            <ellipse
              cx="212"
              cy="117"
              rx="12"
              ry="21"
              fill="url(#shell)"
              transform="rotate(35 212 117)"
            />
            <path
              d="M146 128h15l-8 5h6l-15 10 4-8h-5Z"
              fill="#6644db"
              stroke="none"
            />
            <g
              stroke="#70ffea"
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
            >
              <path
                d={
                  [
                    'M128 73v12m39-12v12',
                    'M119 83l9-10 8 10m22 0 9-10 8 10',
                    'M118 71l11 9-11 9m24 0h25',
                    'M120 79h14m26 0h14',
                  ][face]
                }
              />
              <path d="M141 91q6 7 13 0" strokeWidth="3" />
            </g>
          </g>
          <g
            fill="currentColor"
            fontFamily="monospace"
            fontWeight="bold"
            fontSize="19"
          >
            <text x="38" y="55">
              &lt;/&gt;
            </text>
            <text x="237" y="148">
              {'{ }'}
            </text>
          </g>
        </g>
      </svg>
    </button>
  )
}
export function Scenery({ city }: { city: boolean }) {
  return (
    <svg
      aria-hidden
      className="scenery"
      viewBox="0 0 1200 360"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="gameSky" x2="0" y2="1">
          {(city
            ? ['#100a37', '#4133a7', '#fd5795', '#100935']
            : ['#322663', '#ae427e', '#ff925e', '#ffce88']
          ).map((c, i) => (
            <stop key={i} offset={[0, 0.35, 0.74, 1][i]} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id="sunset" x2="0" y2="1">
          <stop stopColor="#fff6c6" />
          <stop offset="1" stopColor="#ff927a" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="#ffb377" stopOpacity=".78" />
          <stop offset="1" stopColor="#ff9570" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="360" fill="url(#gameSky)" />
      {Array.from({ length: 90 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 173) % 1200}
          cy={(i * i * 57) % 190}
          r={i % 4 === 0 ? 1.6 : 0.8}
          fill="#fff"
          opacity=".55"
        />
      ))}
      <circle cx="958" cy="153" r="208" fill="url(#halo)" />
      <circle cx="958" cy="153" r="85" fill="url(#sunset)" />
      {city ? (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              stroke="#db528b"
              strokeWidth={i * 0.85 + 1}
              d={`M866 ${121 + i * 12}h184`}
            />
          ))}
          {[0, 1].map((k) => (
            <g key={k}>
              {Array.from({ length: 44 }, (_, i) => {
                const x = i * 29,
                  h =
                    20 +
                    (((i + 2) * (k + 5) * 47) % 101) +
                    (x > 1010 || x < 840 ? 56 : 0)
                return (
                  <g
                    key={i}
                    transform={`translate(${x + k * 8},${268 - h + k * 34})`}
                    fill={k ? '#191443' : '#493072'}
                  >
                    <path d={`M0 ${h}V0H9V-8H20V0H26V${h}Z`} />
                    <path d="M5 0v-21" stroke="#322251" />
                    <path
                      d={`M2 2V${h - 6}`}
                      stroke={i % 2 ? '#e65bcd' : '#5c83ed'}
                      strokeWidth="2"
                    />
                    {Array.from({ length: Math.floor(h / 11) }, (_, j) => (
                      <path
                        key={j}
                        d={`M8 ${8 + j * 10}h6m3 0h4`}
                        stroke={j % 3 ? '#685dec' : '#f499ff'}
                        opacity={j % 5 ? 0.7 : 0.16}
                        strokeWidth="3"
                      />
                    ))}
                  </g>
                )
              })}
            </g>
          ))}
          <rect y="266" width="1200" height="94" fill="#120d36" />
          <path d="M930 264L586 360H1200L979 264Z" fill="#44277c" />
          {Array.from({ length: 13 }, (_, i) => (
            <path
              key={i}
              d={`M${924 + 5 * i} 265L${450 + i * 75} 360`}
              stroke="#bc60fe"
              strokeWidth="2"
            />
          ))}
          {[269, 275, 284, 297, 316, 343].map((y) => (
            <path key={y} d={`M0 ${y}H1200`} stroke="#6558e3" />
          ))}
          <path
            d="M420 360L918 266H936L501 360M1150 360L978 266H988L1200 350V360"
            fill="#72fffe"
          />
          <path d="M735 33l161 40-100-15z" fill="#b3dfff" />
        </>
      ) : (
        <>
          <path
            fill="#974271"
            d="M0 177L590 83L725 174L803 124L943 220L1094 132L1200 193V294H0Z"
          />
          <path
            fill="#66346a"
            d="M0 250L568 121L656 184L780 84L896 212L939 248L1200 196V270H0Z"
          />
          <path
            fill="#ffbab2"
            d="M706 144L780 84L853 165L795 130L807 149L770 119L741 143L756 123Z"
          />
          <path
            fill="#3d285b"
            d="M0 265L580 164L669 193L747 157L917 258L1087 175L1200 156V270H0Z"
          />
          {Array.from({ length: 27 }, (_, i) => (
            <path
              key={i}
              d={`M${(i * 173) % 1200} ${271 + ((i * 13) % 88)}h${(i % 5) * 26 + 32}`}
              stroke="#fff0ae"
              strokeWidth={(i % 3) + 1}
              opacity=".66"
            />
          ))}
          <path
            fill="#211937"
            d="M0 206L520 180L666 251L813 258L902 303L1008 273L1122 201L1200 217V360H0Z"
          />
          <g fill="#a62d49" stroke="#421934" strokeWidth="4">
            <path d="M891 133h16l-8 173h-22zM1023 133h-16l8 172h22z" />
            <path d="M860 111Q955 131 1056 111L1038 135Q954 150 878 135Z M868 163H1048V175H868Z" />
            <rect
              x="943"
              y="135"
              width="29"
              height="36"
              fill="#422042"
              stroke="#eda169"
            />
          </g>
          <path
            fill="#22162f"
            d="M839 93Q954 119 1078 93L1058 116Q958 136 858 116Z"
          />
          <path
            d="M1200 9Q1100 96 1073 227M1200 24Q1120 48 1010 40"
            stroke="#31182e"
            strokeWidth="13"
            fill="none"
          />
          {Array.from({ length: 64 }, (_, i) => (
            <circle
              key={i}
              cx={1190 - ((i * 53) % 216)}
              cy={(i * i * 11) % 62}
              r={10 + (i % 14)}
              fill={['#d54b72', '#fe7991', '#84284d', '#fc9a9c'][i % 4]}
            />
          ))}
          {Array.from({ length: 26 }, (_, i) => (
            <ellipse
              key={i}
              cx={1190 - ((i * 89) % 460)}
              cy={(i * 131) % 348}
              rx="4"
              ry="2"
              fill="#ffb0bb"
            />
          ))}
        </>
      )}
    </svg>
  )
}
