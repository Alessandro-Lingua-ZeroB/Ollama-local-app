// Draw the mascot in the same coordinate system as the mountain scene.
function drawLlama(c,x,y,scale){
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  const fill=(d,color)=>{c.fillStyle=color;c.fill(new Path2D(d))};
  const ink='#332c31',fur='#fff4d9',shade='#e5b68c';
  // Rock shelf and grasses
  fill('M-108 34L-64 4 -39 1 -21 -3 32 -5 69 -2 96 -9 167 -18 220 50 -100 54Z','#263a3a');
  fill('M-64 4L-39 1 -21 -3 33 -5 69 -2 19 -1 4 2 -25 1 -42 6Z','#49605a');
  fill('M-26 0l-7 -16 8 10 -1 -16 5 15 7 -6 -6 13 M78 -2l-8 -15 8 10 5 -19 -1 16 11 -7 -10 15','#263a3a');
  fill('M-5 -3Q23 -8 63 -5L50 -1 1 0Z','#1b2e2f');
  // Legs, fleece, tail
  fill('M6 -37L16 -29 13 -7 10 -3 6 -4 7 -14 5 -21Z M35 -35L48 -29 44 -16 44 -6 38 -5 36 -20Z',shade);
  fill('M46 -52Q59 -47 62 -59Q71 -51 61 -43L52 -39Z',shade);
  fill('M-5 -77Q4 -84 11 -77L16 -57Q22 -52 28 -55Q34 -52 39 -55Q47 -56 50 -53Q58 -55 61 -43Q64 -39 60 -34L57 -24 58 -12 54 -4 49 -5 50 -15 44 -29Q40 -26 33 -29Q29 -26 24 -29L21 -19 22 -6 16 -4 14 -20 11 -27Q4 -28 3 -36Q-5 -41 -4 -49Q-9 -52 -6 -59Q-10 -64 -5 -77Z',fur);
  fill('M13 -29Q26 -35 40 -32L45 -38 53 -31 50 -15 44 -29Q37 -26 33 -29Q27 -26 24 -29L21 -19Z','#f1cd9d');
  fill('M6 -6h6l-1 4H4z M16 -7h6l-1 4h-7z M38 -8h6v4h-8z M49 -7h7l-2 4h-7z',ink);
  // Woven blanket
  fill('M19 -56Q34 -53 51 -55L51 -32Q35 -28 18 -33Z','#be4325');
  fill('M19 -52Q34 -49 51 -51V-39Q37 -36 19 -40Z','#235e60');
  for(let i=0;i<3;i++){
    const a=24+i*11,b=i===1?-43.8:-45;
    fill('M'+a+' '+b+'m-5 0 5 -5 5 5 -5 5Z','#f3ab49');
    fill('M'+a+' '+b+'m-2 0 2 -2 2 2 -2 2Z',fur);
  }
  fill('M19 -37Q35 -33 51 -36V-34Q35 -31 18 -35Z',fur);
  // Ears, face and scarf
  fill('M-5 -84Q-15 -108 -9 -107Q-3 -104 2 -91Q7 -97 13 -107Q18 -107 13 -87L9 -81Z',fur);
  fill('M6 -88L12 -102 11 -89Z M-5 -88L-9 -103 -1 -90Z','#df9776');
  fill('M-12 -83Q-12 -90 -6 -90Q-3 -95 1 -91Q6 -93 10 -88Q15 -88 14 -81Q17 -78 11 -73L10 -66 -4 -66 -7 -72Q-20 -71 -21 -78Q-20 -82 -12 -83Z',fur);
  fill('M-21 -78Q-20 -82 -16 -82Q-6 -83 -5 -75Q-11 -70 -18 -74Z','#efc097');
  fill('M-21 -80Q-17 -82 -16 -79L-19 -77Z M-5 -83a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M-16 -75q3 0 5 -2 -1 4 -5 2',ink);
  fill('M-6 -68Q3 -65 12 -69L15 -61Q7 -57 -6 -61Z M11 -65Q18 -72 26 -68L36 -69 33 -64 40 -61Q33 -57 25 -61Q21 -64 13 -60Z','#c84426');
  fill('M-6 -66Q2 -62 12 -67L13 -65Q4 -60 -6 -64Z','#ffb54d');
  c.restore();
}
export function landscape(canvas){
  const c=canvas.getContext('2d',{willReadFrequently:true});
  let painted='';
  function paint(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h){painted='';return}
    const d=Math.min(2,window.devicePixelRatio||1);
    const size=[w,h,d].join('/');
    if(painted===size)return;
    canvas.width=w*d;canvas.height=h*d;
    const u=h/190, W=w/u;
    c.scale(d*u,d*u);
    c.translate(W-960,0);
    let seed=873;
    const r=()=>((seed=seed*16807%2147483647)/2147483647);
    function poly(points,color){
      c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));c.closePath();c.fillStyle=color;c.fill();
    }
    function path(nodes,noise=0){
      const out=[];
      function fork(x,y,X,Y,amt){
        if(X-x<1.6){out.push([x,y]);return}
        let a=(x+X)/2,b=(y+Y)/2+(r()-.5)*amt;
        fork(x,y,a,b,amt*.61);fork(a,b,X,Y,amt*.61);
      }
      nodes.slice(1).forEach(([X,Y],i)=>fork(...nodes[i],X,Y,noise));
      return [...out,nodes.at(-1)];
    }
    const ridge=(p,col,n=10)=>{const a=path(p,n);poly([...a,[980,210],[0,210]],col);return a};
    const sky=c.createLinearGradient(380,0,940,140);
    sky.addColorStop(0,'#faf2e6');sky.addColorStop(1,'#ffdbb6');c.fillStyle=sky;c.fillRect(960-W,0,W,190);
    c.beginPath();c.arc(693,72,48,0,7);c.fillStyle='#f57846';c.fill();
    for(let i=0;i<19;i++){
      const x=430+r()*520,y=28+r()*55,len=20+r()*135;
      poly([[x,y],[x+len*.6,y-r()*3],[x+len,y],[x+15,y+1]],'#fff4dc88');
    }
    ridge([[80,173],[360,112],[430,121],[520,72],[562,93],[610,67],[663,96],[690,84],[724,96],[840,65],[970,84]],'#f6c39b',14);
    ridge([[120,175],[385,130],[460,105],[510,132],[575,100],[623,113],[734,64],[751,69],[807,24],[820,41],[829,38],[857,66],[880,56],[950,101],[962,104]],'#e59870',13);
    poly(path([[644,111],[736,64],[751,69],[807,24]],9).concat([[779,69],[789,65],[714,109],[724,92],[679,115]]),'#f4b888');
    poly(path([[728,77],[807,24]],8).concat([[788,51],[781,50],[776,62],[768,59],[755,72],[754,66]]),'#fff0cf');
    poly([[807,24],[820,41],[829,38],[856,65],[818,49],[823,55],[806,39],[802,49]],'#ffd4a6');
    poly([[806,34],[804,62],[785,76],[825,59],[816,56],[843,63]],'#cf7555');
    ridge([[30,162],[330,115],[398,122],[434,107],[522,78],[599,119],[656,132],[715,115],[792,106],[835,79],[885,86],[952,60],[980,53]],'#d87853',11);
    poly(path([[427,110],[522,78]],8).concat([[501,97],[488,96],[469,112],[478,100]]),'#ffcca0');
    ridge([[50,190],[274,158],[401,154],[461,140],[514,151],[588,125],[654,137],[753,94],[787,98],[875,76],[952,94],[980,88]],'#b75a41',12);
    function tree(x,y,h,col){
      c.fillStyle=col;c.fillRect(x-h*.013,y-h,h*.026,h*1.04);
      for(let dir of [-1,1]){
        const a=[[x,y-h]];
        for(let i=1;i<=17;i++){
          let dy=i/19;
          a.push([x+dir*h*dy*(.15+.12*r()),y-h*(1-dy)],[x+dir*h*dy*(.065+.06*r()),y-h*(1-dy+.045)]);
        }
        poly([...a,[x,y-h*.13]],col);
      }
    }
    function forest(p,col,scale){
      const a=ridge(p,col,6);
      for(let [x,y] of a)if(r()>.3)tree(x,y+3,(4+r()*scale),col);
    }
    forest([[218,191],[374,149],[452,148],[505,130],[590,146],[664,162],[780,131],[818,137],[919,93],[978,90]],'#995540',11);
    forest([[212,199],[406,175],[487,152],[527,151],[617,179],[755,145],[812,139],[904,114],[976,94]],'#584442',18);
    forest([[210,206],[413,193],[520,172],[582,189],[641,177],[718,185],[822,155],[874,150],[969,120]],'#2c4040',19);
    for(let [x,y,t] of [[566,183,34],[579,186,29],[845,160,52],[857,163,33],[887,157,72],[915,149,94],[944,137,69],[931,138,40],[815,174,34],[764,184,30],[960,134,116],[440,175,40]])tree(x,y,t,'#263a3a');
    for(let [x,y,s] of [[563,42,7],[590,50,5],[579,31,4],[620,55,3],[866,29,5],[879,21,3]]){
      c.strokeStyle='#644338';c.lineWidth=1.35;c.beginPath();c.moveTo(x-s,y-s*.4);c.quadraticCurveTo(x-s*.2,y-s*.33,x,y+s*.3);c.quadraticCurveTo(x+s*.3,y-s*.65,x+s,y-s*.55);c.stroke();
    }
    drawLlama(c,960-Math.min(210,W*.193),171,W<630?.78:1);
    const fade=c.createLinearGradient(960-W,0,960-W+Math.min(W*.76,Math.max(515,W-355)),0);
    fade.addColorStop(0,'#faf2e6');fade.addColorStop(W<710?.58:.41,'#faf2e6');fade.addColorStop(W<710?.78:.67,'#faf2e6df');fade.addColorStop(1,'#faf2e600');
    c.fillStyle=fade;c.fillRect(960-W,0,W,190);
    const img=c.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<img.data.length;i+=4){const v=(r()-.5)*14;for(let j=0;j<3;j++)img.data[i+j]+=v}
    c.putImageData(img,0,0);
    painted=size;
  }
  const redraw=()=>{painted='';paint()};
  canvas.addEventListener('contextrestored',redraw);
  new ResizeObserver(paint).observe(canvas);
  return redraw;
}
