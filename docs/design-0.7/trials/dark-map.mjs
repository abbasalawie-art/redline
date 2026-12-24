// Trial for SPEC 5.6, the first rule: contrast on white in, contrast on dark out, hue kept. Since 0.7.1 the rule is table() in app/js/dark.js: with this one yellow, cyan and lime all but vanished.
export const G=[30,34,40];
export const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}, enc=v=>Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055));
export const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2], L=c=>lum(c.map(lin)), C=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
export const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
export function map(c,G0=G){const g=G0.map(lin),Lg=lum(g),top0=Math.log(1.05/(Lg+.05)),l=c.map(lin),u=Math.log(1.05/(lum(l)+.05))/Math.log(21),T=(Lg+.05)*Math.exp(top0*u+.3*Math.sin(Math.PI*u))-.05;
 const N=g.map(v=>v+(T-Lg)/(1-Lg)*(1-v)),mx=Math.max(...c),mn=Math.min(...c),s=mx?1-(mn/mx)**3:0;if(!s)return N.map(enc);
 const top=Math.max(...l),f=l.map(v=>v/top),Lf=lum(f);const H=T<=Lf?f.map(v=>v*T/Lf):f.map(v=>v+(T-Lf)/(1-Lf)*(1-v));
 return N.map((v,i)=>enc(Math.max(0,Math.min(1,H[i]*s+v*(1-s)))));}
