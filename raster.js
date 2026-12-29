// Canvas passes receive all of their dependencies. No document, editor globals or implicit randomness.
const Raster=(()=>{
  function clamp(v,min,max){return Math.max(min,Math.min(max,v))}
  function byte(v){return clamp(v,0,255)}

  function pixels(ctx,w,h,s,rnd){
    // Zero delegates to Bits. Automation may sweep through fractional Poster values.
    const levels = s.poster > 0 ? Math.max(2, Math.round(s.poster)) : 2 ** Math.round(s.bits);
    const tint = s.hue || s.sat;
    const adjustColor = s.contrast || s.bright || tint;
    if (!adjustColor && !s.gray && !s.invert && !s.solar && !s.duotone && !s.posterBurn &&
        levels === 256 && !s.noise && !s.dither && !s.threshold) return;

    const image = ctx.getImageData(0,0,w,h), d = image.data;
    const contrast = (259 * (s.contrast + 255)) / (255 * (259 - s.contrast));
    const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i+1], b = d[i+2];
      if (adjustColor) {
        // HSL assumes valid RGB channels. Out-of-range highlights can otherwise
        // wrap through zero saturation and turn a bright swatch gray.
        r = byte(contrast * (r - 128) + 128 + s.bright);
        g = byte(contrast * (g - 128) + 128 + s.bright);
        b = byte(contrast * (b - 128) + 128 + s.bright);
        if (tint) {
          const [hue, saturation, light] = rgbToHsl(r,g,b);
          [r,g,b] = hslToRgb((hue + s.hue/360 + 1) % 1, clamp(saturation * (1 + s.sat/100), 0, 1), light);
        }
      }
      if (s.gray) r = g = b = .299*r + .587*g + .114*b;
      if (s.invert) { r = 255-r; g = 255-g; b = 255-b; }
      if (s.solar && (r+g+b)/3 > s.solar) { r = 255-r; g = 255-g; b = 255-b; }
      if (s.duotone) {
        const y = (r+g+b)/765, amount = s.duotone/100;
        r = r*(1-amount) + (40+220*y)*amount;
        g = g*(1-amount) + (20+80*y)*amount;
        b = b*(1-amount) + (120+120*(1-y))*amount;
      }
      if (s.posterBurn && (r+g+b)/3 < 80*s.posterBurn/100) {
        r *= 1.4; g *= .35; b *= .18;
      }
      if (levels < 256) {
        const steps = levels - 1;
        r = Math.round(r/255*steps)/steps*255;
        g = Math.round(g/255*steps)/steps*255;
        b = Math.round(b/255*steps)/steps*255;
      }
      if (s.noise) {
        const noise = (rnd()*2-1)*s.noise;
        r += noise; g += noise; b += noise;
      }
      if (s.dither) {
        const p = i/4, x = p%w, y = Math.floor(p/w);
        const offset = (bayer[(y%4)*4 + x%4]/15 - .5)*s.dither*2;
        r += offset; g += offset; b += offset;
      }
      if (s.threshold) r = g = b = .299*r + .587*g + .114*b >= s.threshold ? 255 : 0;
      d[i] = byte(r); d[i+1] = byte(g); d[i+2] = byte(b);
    }
    ctx.putImageData(image,0,0);
  }

  function half(ctx,w,h,s){
    const step = Math.max(3, Math.floor(s.half));
    // Read before drawing so every dot samples the same unmodified frame.
    const d = ctx.getImageData(0,0,w,h).data;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#000';
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const i = (y*w+x)*4;
        const brightness = (d[i]+d[i+1]+d[i+2])/765;
        ctx.beginPath();
        ctx.arc(x, y, (1-brightness)*step*.55, 0, Math.PI*2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function sortPix(ctx,w,h,s,rnd){
    const count = Math.floor(h * s.sort / 100);
    if (!count || w < 2) return;
    const image = ctx.getImageData(0,0,w,h), d = image.data;
    const rows = Uint32Array.from({ length: h }, (_, i) => i);
    const positions = new Uint32Array(w);
    const colors = new Uint8Array(w * 3);
    const offsets = new Uint32Array(766); // RGB sums range from 0 to 765.

    for (let n = 0; n < count; n++) {
      // Partial Fisher-Yates: one seeded draw per row, without replacement.
      const pick = n + Math.floor(rnd() * (h-n));
      const y = rows[pick];
      rows[pick] = rows[n];
      offsets.fill(0);
      let length = 0;
      for (let x = 0; x < w; x++) {
        const i = (y*w+x)*4;
        const sum = d[i]+d[i+1]+d[i+2];
        if (sum <= 3*110) continue;
        positions[length++] = i;
        offsets[sum]++;
      }
      if (length < 2) continue;

      // Stable counting sort. Stage RGB in brightness order, then scatter it
      // into the original bright positions so dark gaps and alpha stay put.
      let start = 0;
      for (let sum = 331; sum < offsets.length; sum++) {
        const frequency = offsets[sum];
        offsets[sum] = start;
        start += frequency;
      }
      for (let j = 0; j < length; j++) {
        const i = positions[j], sum = d[i]+d[i+1]+d[i+2];
        const out = offsets[sum]++ * 3;
        colors[out] = d[i]; colors[out+1] = d[i+1]; colors[out+2] = d[i+2];
      }
      for (let j = 0; j < length; j++) {
        const i = positions[j];
        d[i] = colors[3*j]; d[i+1] = colors[3*j+1]; d[i+2] = colors[3*j+2];
      }
    }
    ctx.putImageData(image,0,0);
  }

  function rgbToHsl(r,g,b){
    r/=255; g/=255; b/=255;
    const max=Math.max(r,g,b), min=Math.min(r,g,b);
    const light=(max+min)/2;
    if(max===min)return [0,0,light];
    const delta=max-min;
    const saturation=light>.5?delta/(2-max-min):delta/(max+min);
    const hue=max===r?(g-b)/delta+(g<b?6:0):max===g?(b-r)/delta+2:(r-g)/delta+4;
    return [hue/6,saturation,light];
  }

  function hslToRgb(h,s,l){
    if(!s)return [l*255,l*255,l*255];
    const q=l<.5?l*(1+s):l+s-l*s, p=2*l-q;
    function channel(t){
      if(t<0)t+=1;
      if(t>1)t-=1;
      const value=t<1/6?p+(q-p)*6*t:t<1/2?q:t<2/3?p+(q-p)*(2/3-t)*6:p;
      return value*255;
    }
    return [channel(h+1/3),channel(h),channel(h-1/3)];
  }

  return {pixels,half,sortPix};
})();
if(typeof module!=='undefined')module.exports=Raster;
