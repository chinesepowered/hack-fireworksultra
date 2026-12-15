import "./Mascot.css";

export type MascotMood =
  | "idle"
  | "thinking"
  | "working"
  | "testing"
  | "happy"
  | "worried"
  | "sleeping";

type Props = {
  mood: MascotMood;
  size?: number;
};

export function Mascot({ mood, size = 240 }: Props) {
  return (
    <div className={`mascot mascot--${mood}`} style={{ width: size, height: size * 0.85 }}>
      <svg viewBox="0 0 260 220" className="capy-svg" role="img" aria-label="Capy the capybara">
        <defs>
          <linearGradient id="capyBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#CE9A69" />
            <stop offset="1" stopColor="#A9703F" />
          </linearGradient>
          <linearGradient id="capyWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#93D4CB" />
            <stop offset="1" stopColor="#54ACA3" />
          </linearGradient>
          <radialGradient id="capyYuzu" cx="0.35" cy="0.3" r="1">
            <stop offset="0" stopColor="#FFC96E" />
            <stop offset="1" stopColor="#EF9A2E" />
          </radialGradient>
          <clipPath id="capyPool">
            <ellipse cx="130" cy="184" rx="106" ry="30" />
          </clipPath>
        </defs>

        <g className="capy-steam">
          <path className="wisp wisp-1" d="M96 52 q12 -14 0 -30 q-10 -13 4 -26" />
          <path className="wisp wisp-2" d="M132 44 q12 -14 0 -30 q-10 -13 4 -26" />
          <path className="wisp wisp-3" d="M166 52 q12 -14 0 -30 q-10 -13 4 -26" />
        </g>

          <ellipse cx="130" cy="184" rx="106" ry="30" fill="url(#capyWater)" opacity="0.9" />

        <g className="capy-body">
          <ellipse className="ear ear-left" cx="88" cy="61" rx="9" ry="7" fill="#8E5C31" />
          <ellipse className="ear ear-right" cx="172" cy="61" rx="9" ry="7" fill="#8E5C31" />
          <ellipse cx="88" cy="62" rx="4.5" ry="3.5" fill="#6E4523" />
          <ellipse cx="172" cy="62" rx="4.5" ry="3.5" fill="#6E4523" />

          <ellipse cx="130" cy="146" rx="69" ry="50" fill="url(#capyBody)" />
          <rect x="82" y="61" width="96" height="74" rx="33" fill="url(#capyBody)" />

          <rect x="97" y="102" width="66" height="33" rx="17" fill="#EFCFA6" />
          <ellipse cx="130" cy="112" rx="10.5" ry="5.5" fill="#54371F" />
          <path className="capy-mouth" d="M120 125 q10 6 20 0" stroke="#54371F" strokeWidth="3" fill="none" strokeLinecap="round" />

          <g className="capy-eyes">
            <g className="eye eye-left">
              <ellipse cx="108" cy="89" rx="4.6" ry="5.4" fill="#31200F" />
              <circle cx="109.7" cy="86.8" r="1.8" fill="#FFF9EF" opacity="0.9" />
            </g>
            <g className="eye eye-right">
              <ellipse cx="152" cy="89" rx="4.6" ry="5.4" fill="#31200F" />
              <circle cx="153.7" cy="86.8" r="1.8" fill="#FFF9EF" opacity="0.9" />
            </g>
          </g>
          <g className="capy-eyes-happy">
            <path d="M101 91 q7 -9 14 0" stroke="#31200F" strokeWidth="3.8" fill="none" strokeLinecap="round" />
            <path d="M145 91 q7 -9 14 0" stroke="#31200F" strokeWidth="3.8" fill="none" strokeLinecap="round" />
          </g>
          <g className="capy-eyes-worried">
            <path d="M100 82 q8 -6 15 -1" stroke="#31200F" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M160 82 q-8 -6 -15 -1" stroke="#31200F" strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>

          <ellipse cx="90" cy="105" rx="8.5" ry="5" fill="#E58C6A" opacity="0.42" />
          <ellipse cx="170" cy="105" rx="8.5" ry="5" fill="#E58C6A" opacity="0.42" />

          <ellipse className="paw paw-left" cx="88" cy="168" rx="17" ry="11" fill="#B5814F" />
          <ellipse className="paw paw-right" cx="172" cy="168" rx="17" ry="11" fill="#B5814F" />
        </g>

        <g clipPath="url(#capyPool)">
          <ellipse cx="130" cy="200" rx="124" ry="36" fill="url(#capyWater)" />
          <ellipse className="ripple ripple-1" cx="130" cy="176" rx="58" ry="10" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2.5" />
          <ellipse className="ripple ripple-2" cx="130" cy="176" rx="58" ry="10" fill="none" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="2" />
          <ellipse className="ripple ripple-3" cx="130" cy="176" rx="58" ry="10" fill="none" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1.5" />
        </g>

        <g className="capy-yuzu">
          <circle cx="130" cy="54" r="13.5" fill="url(#capyYuzu)" />
          <path className="capy-leaf" d="M130 41.5 q11 -9 18 -2 q-9 7 -18 2" fill="#6FA85C" />
          <circle cx="124" cy="49" r="3.6" fill="#FFF6E3" opacity="0.55" />
        </g>

        <g className="capy-sparkles">
          <path className="spark spark-1" d="M46 96 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z" fill="#F2A33C" />
          <path className="spark spark-2" d="M216 110 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" fill="#F2A33C" />
          <path className="spark spark-3" d="M60 160 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="#8FD0C8" />
        </g>

        <path className="capy-sweat" d="M196 74 q6 10 0 16 q-7 -6 0 -16z" fill="#7FC7E8" />
        <g className="capy-bubbles">
          <circle className="bubble bubble-1" cx="196" cy="52" r="5" fill="#B98A5C" />
          <circle className="bubble bubble-2" cx="210" cy="40" r="6.5" fill="#B98A5C" />
          <circle className="bubble bubble-3" cx="226" cy="26" r="8" fill="#B98A5C" />
        </g>
      </svg>
    </div>
  );
}
