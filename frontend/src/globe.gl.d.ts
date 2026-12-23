declare module "globe.gl" {
  interface GlobeInstance {
    (element: HTMLElement): GlobeInstance;
    width(w: number): GlobeInstance;
    height(h: number): GlobeInstance;
    globeImageUrl(url: string): GlobeInstance;
    bumpImageUrl(url: string): GlobeInstance;
    backgroundImageUrl(url: string): GlobeInstance;
    pointOfView(pov: { lat?: number; lng?: number; altitude?: number }, transitionMs?: number): GlobeInstance;
    atmosphereColor(color: string): GlobeInstance;
    atmosphereAltitude(alt: number): GlobeInstance;
    animateIn(animate: boolean): GlobeInstance;
    pointsData(data: any[]): GlobeInstance;
    pointLat(fn: (d: any) => number): GlobeInstance;
    pointLng(fn: (d: any) => number): GlobeInstance;
    pointColor(fn: (d: any) => string): GlobeInstance;
    pointAltitude(fn: (d: any) => number): GlobeInstance;
    pointRadius(fn: (d: any) => number): GlobeInstance;
    pointLabel(fn: (d: any) => string): GlobeInstance;
    onPointClick(fn: (d: any) => void): GlobeInstance;
    ringsData(data: any[]): GlobeInstance;
    ringLat(fn: (d: any) => number): GlobeInstance;
    ringLng(fn: (d: any) => number): GlobeInstance;
    ringColor(fn: (d: any) => () => string): GlobeInstance;
    ringMaxRadius(fn: (d: any) => number): GlobeInstance;
    ringPropagationSpeed(speed: number): GlobeInstance;
    ringRepeatPeriod(fn: (d: any) => number): GlobeInstance;
    controls(): any;
    _destructor?: () => void;
  }

  function Globe(config?: { animateIn?: boolean; waitForGlobeReady?: boolean; rendererConfig?: object }): GlobeInstance;
  export default Globe;
}
