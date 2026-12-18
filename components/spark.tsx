import { useId } from 'react'
import { stickers } from '@/lib/social'

// Spark, FuZion's little comet. All expressions share one silhouette.
export function Spark({ mood = 'Hello' }: { mood?: string }) {
  const i = Math.max(
    0,
    stickers.findIndex((s) => s === mood),
  )
  const id = useId().replace(/:/g, '')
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
