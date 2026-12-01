import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill, Composition, Easing, Img, Sequence, cancelRender, continueRender,
  delayRender, interpolate, registerRoot, staticFile, useCurrentFrame,
} from 'remotion';

const capture = {
  ready: {file:'ready.png', top:225, height:394, width:552},
  hello: {file:'hello.png', top:53, height:530, width:1080},
};
const verifiedGit = 'b09cb883b15b';
const servedBuild = 'b09cb883b15b';
const orange = '#fc5b05';
const ink = '#17181b';

function Plate({children, label, title, note}: {
  children: React.ReactNode; label: string; title: string; note: string;
}) {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{background:'#f6f3e9',color:ink,fontFamily:'Recorded Space',padding:'76px 106px'}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',
      borderBottom:'2px solid #c6a489',paddingBottom:25}}>
      <span style={{fontSize:29,fontWeight:700,letterSpacing:1.5,color:'#912d06'}}>{label}</span>
      <span style={{fontSize:28,fontWeight:700}}>APP COMPOSER</span>
    </div>
    <h1 style={{margin:'28px 0 24px',fontSize:91,lineHeight:1.06,letterSpacing:-3}}>{title}</h1>
    <div style={{height:574,position:'relative',borderRadius:24,overflow:'hidden',background:ink,
      opacity:interpolate(frame,[0,11],[.8,1],{extrapolateRight:'clamp'}),
      translate:`0 ${interpolate(frame,[0,18],[25,0],{easing:Easing.out(Easing.cubic),extrapolateRight:'clamp'})}px`}}>
      {children}
    </div>
    <div style={{height:48,marginTop:28,fontSize:41,fontWeight:500}}>{note}</div>
    <div style={{height:4,background:orange,marginTop:25,
      width:`${interpolate(frame,[0,149],[8,100])}%`}} />
  </AbsoluteFill>;
}
function BrowserShot({scene}: {scene: keyof typeof capture}) {
  const entry = capture[scene];
  const fit = 574 / entry.height;
  return <div style={{display:'flex',height:'100%',justifyContent:'center'}}>
    <div style={{position:'relative',width:entry.width*fit,overflow:'hidden'}}>
      <Img src={staticFile(entry.file)} alt="" style={{width:entry.width*fit,
        position:'absolute',top:-entry.top*fit,left:0}} />
    </div>
  </div>;
}
function BuildRecord() {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{padding:'57px 78px',color:'white'}}>
    <div style={{fontSize:50,fontWeight:700,borderBottom:'2px solid #634a42',paddingBottom:34}}>
      https://ready.loftwah.com
    </div>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:40,marginTop:46}}>
      <div>
        <div style={{fontSize:28,color:'#d6c6bb'}}>GIT RELEASE SOURCE</div>
        <div style={{fontSize:73,fontWeight:700,marginTop:18}}>{verifiedGit}</div>
      </div>
      <div style={{opacity:frame>=19?1:0}}>
        <div style={{fontSize:28,color:'#d6c6bb'}}>SERVED BUILD.JSON</div>
        <div style={{fontSize:73,fontWeight:700,marginTop:18}}>{servedBuild}</div>
      </div>
    </div>
    <div style={{opacity:frame>=36?1:0,fontSize:36,fontWeight:700,color:'#ff9457',marginTop:72}}>
      MATCH · PUBLISHED HELLO REFERENCE
    </div>
  </AbsoluteFill>;
}
function Film() {
  const [handle] = useState(() => delayRender('Load the pinned public Space Grotesk'));
  useEffect(() => {
    const font = new FontFace('Recorded Space',`url(${staticFile('SpaceGrotesk.ttf')})`,{weight:'300 700'});
    font.load().then(ready => { document.fonts.add(ready); continueRender(handle); }).catch(cancelRender);
  },[handle]);
  return <>
    <Sequence name="Choose your agent" from={0} durationInFrames={150}>
      <Plate label="APP COMPOSER / GET READY" title="Bring your coding agent." note="Open a folder. Copy the setup request.">
        <BrowserShot scene="ready"/>
      </Plate>
    </Sequence>
    <Sequence name="Live Hello reference" from={150} durationInFrames={150}>
      <Plate label="CLOUDFLARE WORKERS / HTTPS" title="Ship a tiny Hello app." note="A real page your agent can verify.">
        <BrowserShot scene="hello"/>
      </Plate>
    </Sequence>
    <Sequence name="Check the live build" from={300} durationInFrames={150}>
      <Plate label="HELLO REFERENCE / BUILD RECEIPT" title="Check the served source." note="The live build should match your source.">
        <BuildRecord/>
      </Plate>
    </Sequence>
  </>;
}
registerRoot(() => <Composition id="ComposerFilm" component={Film} width={1920} height={1080} fps={30} durationInFrames={450}/>);
