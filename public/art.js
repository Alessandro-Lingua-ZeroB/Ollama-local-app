export function landscape(canvas){
  const c=canvas.getContext('2d');
  function paint(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const d=Math.min(2,window.devicePixelRatio||1);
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
    forest([[218,191],[374,149],[452,148],[505,130],[590,146],[664,162],[780,131],[818,137],[919,93],[978,90]],'#914837',11);
    forest([[212,199],[406,175],[487,152],[527,151],[617,179],[755,145],[812,139],[904,114],[976,94]],'#663a31',18);
    forest([[210,206],[413,193],[520,172],[582,189],[641,177],[718,185],[822,155],[874,150],[969,120]],'#392f2a',19);
    for(let [x,y,t] of [[566,183,34],[579,186,29],[845,160,52],[857,163,33],[887,157,72],[915,149,94],[944,137,69],[931,138,40],[815,174,34],[764,184,30],[960,134,116],[440,175,40]])tree(x,y,t,'#392f2a');
    for(let [x,y,s] of [[563,42,7],[590,50,5],[579,31,4],[620,55,3],[866,29,5],[879,21,3]]){
      c.strokeStyle='#644338';c.lineWidth=1.35;c.beginPath();c.moveTo(x-s,y-s*.4);c.quadraticCurveTo(x-s*.2,y-s*.33,x,y+s*.3);c.quadraticCurveTo(x+s*.3,y-s*.65,x+s,y-s*.55);c.stroke();
    }
    const fade=c.createLinearGradient(960-W,0,960-W+Math.min(W*.66,Math.max(500,W-360)),0);
    fade.addColorStop(0,'#faf2e6');fade.addColorStop(.4,'#faf2e6');fade.addColorStop(.68,'#faf2e6da');fade.addColorStop(1,'#faf2e600');
    c.fillStyle=fade;c.fillRect(960-W,0,W,190);
    const img=c.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<img.data.length;i+=4){const v=(r()-.5)*14;for(let j=0;j<3;j++)img.data[i+j]+=v}
    c.putImageData(img,0,0);
  }
  new ResizeObserver(paint).observe(canvas);
}
