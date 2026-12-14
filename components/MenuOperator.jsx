'use client';

// Stylized low-poly tactical operator — pure inline SVG + CSS animation.
// Non-interactive decoration for the landing screen's open left area.
export default function MenuOperator() {
  return (
    <svg
      className="menu-operator"
      viewBox="0 0 640 720"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mo-steel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#39434e" />
          <stop offset="0.5" stopColor="#2d353f" />
          <stop offset="1" stopColor="#1e242b" />
        </linearGradient>
        <linearGradient id="mo-barrel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a5663" />
          <stop offset="1" stopColor="#232a32" />
        </linearGradient>
      </defs>

      {/* ============ LEGS (breathing group only) ============ */}
      <g className="mo-breathe">
        {/* back leg */}
        <polygon points="252,430 305,428 292,640 285,690 238,688 246,620" fill="#1a2027" stroke="#0b0d0f" strokeWidth="2" />
        <polygon points="285,640 305,428 330,430 320,640" fill="#232a32" stroke="#0b0d0f" strokeWidth="1.5" />
        {/* back boot */}
        <polygon points="238,688 285,690 285,706 230,706" fill="#14181d" stroke="#0b0d0f" strokeWidth="2" />

        {/* front leg */}
        <polygon points="330,430 392,428 418,640 410,690 368,690 352,640" fill="#232a32" stroke="#0b0d0f" strokeWidth="2" />
        <polygon points="352,640 392,428 418,430 400,640" fill="#2d353f" stroke="#0b0d0f" strokeWidth="1.5" />
        {/* front boot */}
        <polygon points="368,690 410,690 418,706 362,706" fill="#14181d" stroke="#0b0d0f" strokeWidth="2" />

        {/* ============ UPPER BODY (breath + recoil) ============ */}
        <g className="mo-upper">
          {/* torso / vest */}
          <polygon points="238,300 268,292 402,288 432,420 382,458 258,442 232,352" fill="#232a32" stroke="#0b0d0f" strokeWidth="2.5" />
          {/* chest plate facet */}
          <polygon points="268,300 395,296 420,410 375,438 272,425 252,355" fill="url(#mo-steel)" stroke="#0b0d0f" strokeWidth="1.5" />
          {/* facet highlights */}
          <polygon points="285,315 360,310 372,390 330,405 292,385" fill="#3a4550" opacity="0.55" />
          <polygon points="395,300 418,340 405,385 385,360" fill="#46525f" opacity="0.4" />
          {/* belt / lower vest */}
          <polygon points="255,440 385,455 378,485 262,470" fill="#1a2027" stroke="#0b0d0f" strokeWidth="2" />
          {/* pouch facets */}
          <polygon points="300,452 345,458 342,478 298,472" fill="#2d353f" stroke="#0b0d0f" strokeWidth="1" />
          <polygon points="355,456 385,460 382,478 352,474" fill="#2d353f" stroke="#0b0d0f" strokeWidth="1" />

          {/* shoulder pads */}
          <polygon points="245,295 285,285 295,330 258,338" fill="#2d353f" stroke="#0b0d0f" strokeWidth="2" />
          <polygon points="398,288 435,298 428,340 392,332" fill="#2d353f" stroke="#0b0d0f" strokeWidth="2" />
          {/* shoulder rim light */}
          <polygon points="250,296 282,287 290,296 255,304" fill="#e8edf2" opacity="0.5" />

          {/* neck */}
          <polygon points="315,258 360,255 365,292 312,292" fill="#14181d" stroke="#0b0d0f" strokeWidth="1.5" />

          {/* helmet */}
          <polygon points="292,168 338,158 372,185 382,225 362,262 315,272 278,248 270,205 280,180" fill="#2d353f" stroke="#0b0d0f" strokeWidth="2.5" />
          {/* helmet facets */}
          <polygon points="300,175 340,168 365,190 330,200" fill="#3a4550" opacity="0.6" />
          <polygon points="338,160 370,185 360,225 340,215" fill="#46525f" opacity="0.45" />
          {/* visor / face shadow */}
          <polygon points="330,215 365,228 358,258 325,252" fill="#10141a" stroke="#0b0d0f" strokeWidth="1.5" />
          {/* helmet rim light (crisp white) */}
          <polygon points="296,172 336,162 366,186 340,172" fill="#f4f8fb" opacity="0.85" />
          <polygon points="368,222 380,228 362,236" fill="#f4f8fb" opacity="0.5" />

          {/* rear arm (his left, toward stock) */}
          <polygon points="270,330 238,352 248,410 285,405 292,360" fill="#232a32" stroke="#0b0d0f" strokeWidth="2" />
          <polygon points="285,400 330,408 325,425 282,418" fill="#3a4550" stroke="#0b0d0f" strokeWidth="1.5" />

          {/* front arm (his right, under handguard) */}
          <polygon points="398,335 438,360 470,395 455,415 420,395 395,360" fill="#232a32" stroke="#0b0d0f" strokeWidth="2" />
          <polygon points="425,390 470,402 462,418 420,408" fill="#3a4550" stroke="#0b0d0f" strokeWidth="1.5" />

          {/* ============ RIFLE (points right) ============ */}
          <g className="mo-rifle">
            {/* stock */}
            <polygon points="292,378 348,372 356,418 300,424" fill="#1a2027" stroke="#0b0d0f" strokeWidth="2" />
            {/* receiver */}
            <polygon points="348,370 468,366 476,420 354,424" fill="url(#mo-steel)" stroke="#0b0d0f" strokeWidth="2" />
            {/* handguard */}
            <polygon points="468,362 552,356 560,420 478,424" fill="#232a32" stroke="#0b0d0f" strokeWidth="2" />
            {/* handguard rail facets */}
            <polygon points="480,372 545,368 550,385 486,388" fill="#39434e" stroke="#0b0d0f" strokeWidth="1" />
            <polygon points="486,392 548,390 552,405 490,406" fill="#2d353f" stroke="#0b0d0f" strokeWidth="1" />
            {/* barrel */}
            <polygon points="552,378 618,374 618,392 556,396" fill="url(#mo-barrel)" stroke="#0b0d0f" strokeWidth="1.5" />
            {/* barrel rim light */}
            <polygon points="556,379 612,376 612,381 558,384" fill="#e8edf2" opacity="0.55" />
            {/* front sight */}
            <polygon points="585,360 592,360 590,378 584,378" fill="#39434e" stroke="#0b0d0f" strokeWidth="1" />
            {/* magazine */}
            <polygon points="392,424 432,424 426,478 392,478" fill="#1a2027" stroke="#0b0d0f" strokeWidth="2" />
            <polygon points="398,432 426,432 422,470 400,470" fill="#232a32" stroke="#0b0d0f" strokeWidth="1" />
            {/* grip */}
            <polygon points="338,424 360,424 352,462 332,462" fill="#14181d" stroke="#0b0d0f" strokeWidth="2" />
          </g>

          {/* ============ FIRING FX ============ */}
          {/* muzzle flash — geometric 4-point star at barrel tip (618,383) */}
          <g className="mo-flash">
            <polygon points="618,352 628,372 652,378 628,384 618,406 608,384 584,378 608,372" fill="#ff9d3b" opacity="0.95" />
            <polygon points="618,362 624,376 638,380 624,384 618,398 612,384 598,380 612,376" fill="#ffffff" opacity="0.95" />
          </g>

          {/* tracer streaks shooting right */}
          <polygon className="mo-tracer mo-tracer-1" points="622,380 900,374 900,380 622,386" fill="#ffd9a0" />
          <polygon className="mo-tracer mo-tracer-2" points="622,386 900,384 900,389 622,392" fill="#ffb35c" />

          {/* ejected brass casings near ejection port (~490,400) */}
          <polygon className="mo-case mo-case-1" points="486,396 494,394 496,399 488,401" fill="#d4af37" />
          <polygon className="mo-case mo-case-2" points="488,398 495,397 497,401 490,403" fill="#f0c75e" />
        </g>
      </g>
    </svg>
  );
}
