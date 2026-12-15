export const MODE_KEY = "tripwire:mode";
export const LOOK_KEY = "tripwire:look";

/**
 * Runs in <head> before first paint, so a stored dark mode or Vantage look never flashes.
 * Plain ES5 text: it is inlined into the page, not bundled.
 */
export const THEME_BOOT = `(function(){try{var d=document.documentElement,m=JSON.parse(localStorage.getItem("${MODE_KEY}")||'"system"'),l=JSON.parse(localStorage.getItem("${LOOK_KEY}")||'"console"');var k=m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);d.classList.toggle("dark",k);if(l==="vantage")d.dataset.look="vantage";}catch(e){}})();`;
