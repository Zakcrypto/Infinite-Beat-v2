import * as T from 'three'

// Surface codes are packed with positions so a complete assembly can use one draw call.
export const bronze = 0,
  copper = 1,
  gold = 2,
  ivory = 3,
  black = 4,
  lamp = 5,
  brass = 6,
  pale = 7
export function metal(world: number) {
  const finishes = [
    ['#df7847', '#f0b660', '#ffeacc', '#ffad45'],
    ['#d3a149', '#ffdc86', '#b0e8c2', '#fff082'],
    ['#9aaebf', '#c3e6ee', '#82f3ed', '#49eaff'],
    ['#af7341', '#edbf84', '#9dbdf6', '#719eff'],
    ['#eb5226', '#ffb54d', '#fda276', '#ff7318'],
    ['#e6bb86', '#fff4d8', '#e5cafc', '#ffade7'],
  ][world % 6]
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      palette: { value: finishes.map((c) => new T.Color(c).convertLinearToSRGB()) },
      power: { value: 0 },
      time: { value: 0 },
    },
    vertexShader: `
    attribute float finish;
    varying float kind;
    varying vec3 N, P, local;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      N=normalMatrix*normal;
      P=view.xyz;
      local=position;
      kind=finish;
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `
    varying float kind;
    varying vec3 N, P, local;
    uniform vec3 palette[4];
    uniform float power,time;
    float hash(vec2 p){
      vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float panel(float x,float w){return exp(-abs(x)/w);}
    void main(){
      vec3 n=normalize(N);
      vec3 v=normalize(-P);
      if(dot(n,v)<0.)n=-n;
      vec3 r=reflect(-v,n);
      vec3 L=normalize(vec3(-.6,.82,.44));
      float key=clamp(dot(n,L),0.,1.);
      float fr=pow(1.-abs(dot(n,v)),3.);
      float grain=hash(floor(local.xy*640.))-.5;
      float brush=hash(floor(local.xy*vec2(86.,760.)))-.5;
      float shade=.56+.40*smoothstep(.24,.68,length(local.xy))+.07*local.y;
      float s=r.x*.8+r.y*.55+.008*brush;
      float refl=.16+.23*r.y+.08*r.z+.19*r.x+
                 panel(s+.35,.22)*.46+panel(s-.42,.07)*.65+
                 panel(r.y-.78,.10)*.88+panel(s+.62,.027)*.95+
                 panel(r.y+.50,.08)*.53;
      int k=int(kind+.5);
      vec3 base=palette[0];
      if(k==0)base*=vec3(.42,.37,.38);
      if(k==2)base=palette[1];
      if(k==4)base=vec3(.063,.088,.106);
      if(k==6)base=mix(palette[0],palette[1],.52);
      if(k==7)base=palette[2];
      refl*=.78+.22*sin(14.*local.x+4.*local.y);
      vec3 col=base*(refl+.24*key+.065+grain*.052+brush*.063)*shade;
      col+=mix(palette[1],vec3(1.),.66)*(max(0.,refl-.9)*.69+fr*.36)*(k==4?.36:1.);
      col+=vec3(.085,.12,.17)*max(0.,-n.y)*.68;
      if(k==3){
        float soft=.65+.41*key+.14*n.z+.03*brush+.055*grain;
        col=palette[2]*soft*shade+vec3(.025,.027,.039)+fr*.18;
      }
      if(k==5)col=mix(palette[3],vec3(1.,.98,.83),.58+power*.4);
      float bounce=1.-smoothstep(.2,.58,length(local.xy));
      col+=palette[3]*(.07+power*.14)*bounce;
      gl_FragColor=vec4(col,1.);
    }`,
  })
}

export function marble() {
  return new T.ShaderMaterial({
    uniforms: { power: { value: 0 }, tint: { value: new T.Color() }, time: { value: 0 } },
    vertexShader: `
    varying vec3 n;
    void main(){
      n=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    uniform vec3 tint;
    uniform float power,time;
    varying vec3 n;
    void main(){
      vec3 N=normalize(n);
      vec2 p=N.xy;
      float d=length(p);
      float caustic=sin(p.x*24.+sin(p.y*10.+time*.6)*4.+time);
      float hot=1.-smoothstep(.08,.99,length(p+vec2(.15,-.17))+caustic*.025);
      vec3 c=mix(tint,vec3(1.,1.,.92),hot*.98+.04+power*.18);
      c+=vec3(.56,.44,.28)*exp(-abs(d-.915)*41.);
      c+=vec3(.66)*pow(max(0.,dot(N,normalize(vec3(-.57,.63,.54)))),44.);
      c*=1.-.35*smoothstep(.94,1.,d);
      gl_FragColor=vec4(c,1.);
    }`,
  })
}

export function flareMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [x, a] of [
    [0, 1],
    [0.14, 0.91],
    [0.32, 0.42],
    [0.5, 0.15],
    [0.75, 0.044],
    [1, 0],
  ])
    gradient.addColorStop(x, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}
