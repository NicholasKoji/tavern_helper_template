<template>
  <svg
    class="harbor"
    viewBox="-220 0 610 210"
    preserveAspectRatio="xMaxYMax meet"
    fill="currentColor"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="haze" x2="0" y2="1">
        <stop stop-color="var(--sky)" />
        <stop offset="1" stop-color="var(--windows)" stop-opacity=".36" />
      </linearGradient>
      <linearGradient id="mist">
        <stop stop-color="var(--sky)" />
        <stop offset=".52" stop-color="var(--sky)" stop-opacity="0" />
      </linearGradient>
      <pattern id="ripple" width="77" height="14" patternUnits="userSpaceOnUse">
        <path
          d="M5 3h21m8 0h7m15 4h18M0 11h9m7 1h21m8 0h17"
          stroke="currentColor"
          stroke-opacity=".42"
          stroke-width="1.2"
        />
      </pattern>
      <g id="pine">
        <path d="M0 0l-4 11 2-1-5 8 4-1-6 9 7-2v7h3v-7l7 2-5-9 3 1-4-9 2 1z" />
      </g>
      <path id="gull" d="M0 0q6-1 13 3Q20-3 30-2Q20 0 13 7Q7 2 0 0" />
    </defs>
    <path d="M-220 0h610v210H-220z" fill="url(#haze)" />
    <circle cx="208" cy="84" r="49" fill="var(--sun)" />
    <g stroke="var(--sky)" opacity=".8">
      <path d="M79 73h98m-46 5h61m28 10h92m-79-4h42M121 96h65M101 100h107M76 109h230" stroke-width="2" />
      <path d="M65 70h81m104 8h91M102 106h54m53-13h89m-91-2h67" />
    </g>
    <path
      opacity=".24"
      d="M-220 73l35 15 22-7 14 6 31-21 17 1 10 8 19-4 31 29 27-11 14 9 40 8 19-7 9 2 11-5 13 4 17-9 9 3 8-3 25 13 13-1 12 8 18 4 20-9 12 4 12-8 19 2 36-21 16 3 14-12 15 4 28-19 17 4 17-6v91H-220z"
    />
    <path
      opacity=".42"
      d="M-220 116l12-10 31 13 20-8 23 6 29-14 19 1 31 15 12-5 17 1 11-6 15 9 30-13 54 13 21-3 17 4 29-6 12 4 18 1 16 9 12 4 48-18 33-7 36-18 17 2 34-13 13 2v60H-220z"
    />
    <path opacity=".6" d="M-218 139l42-12 8 2 14-12 28 13 18-4 42 9 17-2 8-13 12 2 10 7 11-4 12 3v10z" />
    <use href="#gull" transform="translate(-43 64) rotate(-13) scale(.53)" />
    <use href="#gull" transform="translate(-6 43) rotate(4) scale(.72)" />
    <g opacity=".75">
      <path
        d="M0 117h23v-9h13v12h5v-18h4V89h3v13h5v24h3v-11h8v-7h11v13h4V99h9v25h5v-10h6v12h4v-7h12v9h4v-17h6v-6h6v18h4v-6h9v14h6v-8h4v-5h2v5h3v7h10v-5h8v9h14v3H0z"
      />
      <path
        d="M58 125v-38h-5l9-12 2 8 30 5H60m4-6 17 5m10 1v7m-39 15h31"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
      />
    </g>
    <path opacity=".36" d="M-220 141h610v69H-220z" />
    <path fill="url(#ripple)" d="M-220 142h610v68H-220z" />
    <path
      fill="none"
      stroke="var(--windows)"
      stroke-width="2.2"
      d="M170 143h77m-61 4h49m-57 5h74m-61 6h39m-44 3h26m5 0h17m-50 6h42m-26 4h16m-33 5h44m-42 7h18m5 0h13m-19 6h17m-24 8h15"
    />
    <path
      d="M0 139h122l23 4h-38l-18 5H0zm103 36h56l-8 6h-39zm18-4h21v4h-21zM133 141h1.4v31H133zM136 145l15 24h-15zM131 151l-15 18h15z"
    />
    <path d="M73 184h68m-17 4h48m-22-4h14m-58 8h45" fill="none" stroke="currentColor" stroke-width="1.4" />
    <use href="#gull" transform="translate(97 51) rotate(10) scale(.86)" />
    <use href="#gull" transform="translate(121 35) rotate(-12) scale(.62)" />
    <use href="#gull" transform="translate(151 55) rotate(-9) scale(.45)" />
    <g fill="var(--windows)">
      <path d="M285 52L72 23l-2 20z" opacity=".48" />
      <path d="M272 65h25l8 68h-41z" stroke="currentColor" stroke-width="2.6" />
    </g>
    <path d="M284 68h14l7 63h-20zm-15-22 15-12 16 12zm14-21h2v11h-2zm-17 35h37v4h-37zm6-13h25v13h-25z" />
    <path fill="var(--windows)" d="M275 49h6v8h-6zm8 0h5v8h-5z" />
    <path d="M270 80h29l1 10h-31zm-2 22h34l1 10h-36z" fill="var(--sun)" />
    <path fill="none" stroke="currentColor" stroke-width="1.5" d="M267 62v-8h34v8m-30-8v7m26-7v7m-27 6h29" />
    <path
      d="M227 149l5-10h11v-16l14-10 13 10v8l21-7 18 1 11-12 12 3 15-12 13-6 17-20 13 1v131H257l-26-9 21-5 9-8 16-5 10-9-8-2-29 4-6-8-18-1-19-5 9-6z"
    />
    <path d="M249 126h4v7h-4zm8 0h6v5h-6z" fill="var(--windows)" />
    <g fill="none" stroke="var(--sky)" stroke-width="1.7" opacity=".7">
      <path
        d="M226 157l18-11 42-7-19 5-6 5-19 7m3 7 25-8 8-7 40-10m-58 29 37-10 5-6 21-4m-52 45 30-9 17-15 38-8m-60 35 21-8 24-15m-23-43 19-5 9-8"
      />
    </g>
    <use href="#pine" transform="translate(315 91)" />
    <use href="#pine" transform="translate(328 74) scale(1.5)" />
    <use href="#pine" transform="translate(342 85) scale(1.1)" />
    <use href="#pine" transform="translate(363 55) scale(1.75)" />
    <use href="#pine" transform="translate(382 43) scale(1.9)" />
    <path fill="url(#mist)" d="M-220 0h610v210H-220z" />
  </svg>
</template>
<style scoped>
.harbor {
  position: absolute;
  right: 0;
  bottom: 0;
  height: 100%;
  width: auto;
  color: var(--sea);
  pointer-events: none;
}
</style>
