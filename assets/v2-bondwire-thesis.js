/* Page-local controls. The source values and explanation remain readable without JS. */
(() => {
  for (const root of document.querySelectorAll('[data-thesis-results]')) {
    const choices=root.querySelector('[data-thesis-choices]');
    const readout=root.querySelector('[data-thesis-readout]');
    const variants=[...readout.querySelectorAll('[data-thesis-variant]')];
    const select=()=>{
      const value=choices.querySelector('input:checked')?.value;
      if (!variants.some(item=>item.dataset.thesisVariant===value)) return;
      for (const item of variants) item.hidden=item.dataset.thesisVariant!==value;
    };
    choices.addEventListener('change',select);
    select();
    readout.setAttribute('aria-live','polite');
    choices.hidden=false;
  }
  for (const root of document.querySelectorAll('[data-thesis-loss]')) {
    const panel=root.querySelector('[data-thesis-loss-controls]');
    const input=panel.querySelector('input');
    const fields=['current','wire','sense','total'].map(k=>panel.querySelector('[data-thesis-'+k+']'));
    const format=(number,unit)=>number.toLocaleString('en-AU',{maximumFractionDigits:2})+' '+unit;
    const update=()=>{
      const milliamps=input.valueAsNumber, amps=milliamps/1000;
      const wire=amps*amps*.5*1000, sense=amps*amps*.1*1000;
      [format(milliamps,'mA'),format(wire,'mW'),format(sense,'mW'),format(wire+sense,'mW')].forEach((value,i)=>{fields[i].textContent=value;});
      input.setAttribute('aria-valuetext',format(milliamps,'mA'));
    };
    input.addEventListener('input',update);
    update();
    panel.hidden=false;
  }
})();
