/* Start this page's CAD after its poster has had a chance to paint. The
   viewers still own GPU visibility, input, and their static/error states. */
(() => {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const connection=navigator.connection;
  const allowed=({respectMotion=true}={})=>(!respectMotion||!motion.matches)&&!connection?.saveData;
  const idle=callback=>'requestIdleCallback' in window
    ? requestIdleCallback(callback,{timeout:900})
    : setTimeout(callback,0);
  function schedule(start, options) {
    let queued=false, done=false;
    const cleanup=()=>{
      document.removeEventListener('visibilitychange',wake);
      motion.removeEventListener('change',wake);
      connection?.removeEventListener?.('change',wake);
    };
    function wake(){
      if(queued||done||document.hidden||!allowed(options))return;
      queued=true;
      requestAnimationFrame(()=>requestAnimationFrame(()=>idle(()=>{
        queued=false;
        if(done||document.hidden||!allowed(options))return;
        done=true;cleanup();start();
      })));
    }
    document.addEventListener('visibilitychange',wake);
    motion.addEventListener('change',wake);
    connection?.addEventListener?.('change',wake);
    wake();
  }
  window.V2CaseCad=Object.freeze({schedule,allowed,idle});
})();
