import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import Hls from 'hls.js'
import { safeStreamUrl, searchStations, type Station } from './radioApi'
import './App.css'

type Page = 'Home' | 'Radio Room' | 'World Explorer' | 'Station Directory' | 'Radio Garage' | 'Audio Lab' | 'My Library' | 'Visualizer' | 'UGN Live' | 'Settings' | 'About' | 'Help'
const pages: Page[] = ['Home','Radio Room','World Explorer','Station Directory','Radio Garage','Audio Lab','My Library','Visualizer','UGN Live','Settings','About','Help']
const models = [
  ['Cosmic X1','Flagship receiver','cosmic'], ['Heritage R1','Walnut analogue','heritage'], ['Studio Pro','Rack workstation','studio'],
  ['BassStorm','Portable boombox','bass'], ['Drive X','Automotive system','drive'], ['Orbit','Smart circular radio','orbit'],
] as const

function readStored<T>(key:string, fallback:T):T { try { const raw=localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback } catch { return fallback } }

class WebGLBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed ? <div className="fallback-radio">Interactive 3D unavailable — accessible controls remain active.</div> : this.props.children}
}

function CosmicModel({volume,playing,onKnob}:{volume:number;playing:boolean;onKnob:(v:number)=>void}) {
  const ring=useRef<THREE.Mesh>(null)
  useFrame((state)=>{ if(ring.current) ring.current.rotation.z=state.clock.elapsedTime*(playing?0.18:0.03) })
  return <group rotation={[0,-0.18,0]}>
    <mesh castShadow position={[0,0,0]}><boxGeometry args={[5.8,3.2,1.2]}/><meshStandardMaterial color="#12182a" metalness={0.82} roughness={0.22}/></mesh>
    <mesh position={[0,0,0.62]}><boxGeometry args={[5.92,0.12,1.28]}/><meshStandardMaterial color="#8b5cf6" emissive="#7c3aed" emissiveIntensity={1.4}/></mesh>
    {[-1.95,1.95].map(x=><mesh key={x} position={[x,0,0.68]}><boxGeometry args={[1.25,2.05,0.12]}/><meshStandardMaterial color="#070913" metalness={0.4} roughness={0.5}/></mesh>)}
    <mesh position={[0,0.55,0.68]}><boxGeometry args={[2.75,1.25,0.08]}/><meshStandardMaterial color="#07161c" emissive="#22d3ee" emissiveIntensity={0.28}/></mesh>
    <mesh ref={ring} position={[0,-0.75,0.75]} onPointerDown={()=>onKnob(Math.min(100,volume+5))}><cylinderGeometry args={[0.48,0.48,0.22,48]}/><meshStandardMaterial color="#a5a9b8" metalness={0.95} roughness={0.16}/></mesh>
  </group>
}

function RadioScene({volume,playing,onKnob}:{volume:number;playing:boolean;onKnob:(v:number)=>void}) {
  return <Canvas dpr={[1,1.5]} camera={{position:[0,1.4,7.4],fov:38}} shadows>
    <color attach="background" args={["#070913"]}/><ambientLight intensity={0.55}/><pointLight position={[4,5,5]} intensity={45} color="#a855f7"/><pointLight position={[-4,-2,4]} intensity={20} color="#22d3ee"/>
    <CosmicModel volume={volume} playing={playing} onKnob={onKnob}/><OrbitControls enablePan={false} minDistance={5} maxDistance={10} autoRotate={false}/>
  </Canvas>
}

function App(){
  const [page,setPage]=useState<Page>('Home')
  const [station,setStation]=useState<Station|null>(()=>readStored<Station|null>('ugn-current-station',null))
  const [stations,setStations]=useState<Station[]>([])
  const [query,setQuery]=useState('')
  const [country,setCountry]=useState('')
  const [status,setStatus]=useState('Standby')
  const [loading,setLoading]=useState(false)
  const [volume,setVolumeState]=useState(()=>readStored('ugn-volume',65))
  const [muted,setMuted]=useState(false)
  const [favorites,setFavorites]=useState<Station[]>(()=>readStored('ugn-favorites',[]))
  const [activeModel,setActiveModel]=useState(()=>readStored('ugn-model','Cosmic X1'))
  const [rgb,setRgb]=useState(()=>readStored('ugn-rgb','#a855f7'))
  const [eq,setEq]=useState<number[]>(()=>readStored('ugn-eq',[0,0,0,0,0,0,0,0,0,0]))
  const [accent,setAccent]=useState('#8b5cf6')
  const audio=useRef<HTMLAudioElement>(null)
  const hls=useRef<Hls|null>(null)
  const controller=useRef<AbortController|null>(null)
  const [spectrum,setSpectrum]=useState<number[]>(()=>Array(10).fill(18))
  const [audioProcessing,setAudioProcessing]=useState<'pending'|'active'|'direct'>('pending')
  const audioContext=useRef<AudioContext|null>(null)
  const mediaSource=useRef<MediaElementAudioSourceNode|null>(null)
  const analyser=useRef<AnalyserNode|null>(null)
  const compressor=useRef<DynamicsCompressorNode|null>(null)
  const outputGain=useRef<GainNode|null>(null)
  const filters=useRef<BiquadFilterNode[]>([])
  const retryCount=useRef(0)
  const animationFrame=useRef<number>(0)
  const recoveryTimer=useRef<number|null>(null)

  useEffect(()=>{ if(audio.current) audio.current.volume=volume/100 },[volume])
  useEffect(()=>{ localStorage.setItem('ugn-volume',JSON.stringify(volume)); localStorage.setItem('ugn-favorites',JSON.stringify(favorites)); localStorage.setItem('ugn-model',JSON.stringify(activeModel)); localStorage.setItem('ugn-rgb',JSON.stringify(rgb)); localStorage.setItem('ugn-eq',JSON.stringify(eq)) },[volume,favorites,activeModel,rgb,eq])
  useEffect(()=>{const on=(e:KeyboardEvent)=>{if(e.key===' '&&e.target===document.body){e.preventDefault();if(!audio.current)return;if(!station&&stations[0])play(stations[0]);else if(audio.current.paused)audio.current.play().catch(()=>setStatus('Playback unavailable'));else audio.current.pause()}};window.addEventListener('keydown',on);return()=>window.removeEventListener('keydown',on)},[station,stations])

  async function loadStations(search='') { controller.current?.abort(); controller.current=new AbortController(); setLoading(true);setStatus('Loading live stations…'); const p=new URLSearchParams({limit:'80',hidebroken:'true',order:'votes',reverse:'true',name:search,countrycode:country.toUpperCase()});try{const data=await searchStations(p,controller.current.signal);setStations(data);setStatus(`${data.length} stations found`);setStation(current=>current??data[0]??null) }catch(e){if((e as Error).name!=='AbortError')setStatus('Directory unavailable. Check your connection.') }finally{setLoading(false)} }
  useEffect(()=>{ const timer=window.setTimeout(()=>void loadStations(),0); return()=>window.clearTimeout(timer) },[])

  useEffect(()=>{if(station)localStorage.setItem('ugn-current-station',JSON.stringify(station))},[station])

  function setupAudioProcessing(){
    if(!audio.current || mediaSource.current) return
    try {
      const Context=window.AudioContext || (window as typeof window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext
      if(!Context){setAudioProcessing('direct');return}
      const context=new Context()
      audioContext.current=context
      const source=context.createMediaElementSource(audio.current)
      mediaSource.current=source
      const analyserNode=context.createAnalyser();analyserNode.fftSize=512;analyserNode.smoothingTimeConstant=.82;analyser.current=analyserNode
      const compressorNode=context.createDynamicsCompressor();compressorNode.threshold.value=-18;compressorNode.knee.value=12;compressorNode.ratio.value=3;compressorNode.attack.value=.006;compressorNode.release.value=.25;compressor.current=compressorNode
      const gain=context.createGain();gain.gain.value=Math.min(.9,Math.max(.05,volume/100*.9));outputGain.current=gain
      const frequencies=[31,62,125,250,500,1000,2000,4000,8000,16000]
      let previous:AudioNode=source
      filters.current=frequencies.map((frequency,index)=>{const filter=context.createBiquadFilter();filter.type=index===0?'lowshelf':index===frequencies.length-1?'highshelf':'peaking';filter.frequency.value=frequency;filter.Q.value=.9;filter.gain.value=eq[index]||0;previous.connect(filter);previous=filter;return filter})
      previous.connect(compressorNode);compressorNode.connect(gain);gain.connect(analyserNode);analyserNode.connect(context.destination)
      setAudioProcessing('active')
      const bands=new Uint8Array(analyserNode.frequencyBinCount)
      const update=()=>{
        analyserNode.getByteFrequencyData(bands)
        const values=[31,62,125,250,500,1000,2000,4000,8000,16000].map((_,index)=>{
          const start=Math.floor(index*bands.length/10)
          const end=Math.max(start+1,Math.floor((index+1)*bands.length/10))
          let sum=0
          for(let i=start;i<end;i++)sum+=bands[i]
          return Math.round(sum/(end-start)/255*100)
        })
        setSpectrum(values)
        animationFrame.current=requestAnimationFrame(update)
      }
      update()
    }catch{setAudioProcessing('direct')}
  }

  useEffect(()=>{filters.current.forEach((filter,index)=>{filter.gain.value=eq[index]||0})},[eq])
  useEffect(()=>{if(outputGain.current)outputGain.current.gain.value=Math.min(.9,Math.max(.05,volume/100*.9))},[volume])
  useEffect(()=>()=>{if(animationFrame.current)cancelAnimationFrame(animationFrame.current);void audioContext.current?.close()},[])

  useEffect(()=>{
    if(!('mediaSession' in navigator))return
    navigator.mediaSession.metadata=station?new MediaMetadata({title:station.name,artist:station.country||'UGN Radio',album:'Beyond the Frequency'}):null
    navigator.mediaSession.setActionHandler('play',()=>toggle())
    navigator.mediaSession.setActionHandler('pause',()=>toggle())
    navigator.mediaSession.setActionHandler('previoustrack',()=>next())
    navigator.mediaSession.setActionHandler('nexttrack',()=>next())
  },[station,stations])

  async function play(s:Station){
    const url=safeStreamUrl(s.url_resolved||s.url)
    if(!url||!audio.current)return
    retryCount.current=0
    setStation(s);setStatus('Connecting…');hls.current?.destroy();audio.current.pause();audio.current.removeAttribute('src')
    if(/\.m3u8($|\?|#)/i.test(url)&&Hls.isSupported()){
      hls.current=new Hls({enableWorker:true,maxBufferLength:30})
      hls.current.loadSource(url);hls.current.attachMedia(audio.current)
      hls.current.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal&&retryCount.current<3){retryCount.current++;setStatus(`Reconnecting (${retryCount.current}/3)…`);if(data.type===Hls.ErrorTypes.NETWORK_ERROR)hls.current?.startLoad();else hls.current?.recoverMediaError()}})
    }else audio.current.src=url
    setupAudioProcessing()
    if(audioContext.current?.state==='suspended')await audioContext.current.resume()
    try{await audio.current.play();setStatus('Live · playing')}catch{setStatus('Playback blocked or unavailable. Press play or check the stream.')}
  }
  function toggle(){if(!audio.current)return;if(!station&&stations[0]){play(stations[0]);return}if(audio.current.paused)audio.current.play().catch(()=>setStatus('Playback unavailable'));else audio.current.pause()}
  function next(){if(!stations.length)return;const i=station?stations.findIndex(x=>x.stationuuid===station.stationuuid):-1;play(stations[(i+1)%stations.length])}
  function favorite(s:Station){setFavorites(v=>v.some(x=>x.stationuuid===s.stationuuid)?v.filter(x=>x.stationuuid!==s.stationuuid):[...v,s])}

  const globeMarkers=useMemo(()=>stations.filter(s=>typeof s.geo_lat==='number'&&typeof s.geo_long==='number').slice(0,120),[stations])
  function stationCard(s:Station){const fav=favorites.some(x=>x.stationuuid===s.stationuuid);return <article className="station-card" key={s.stationuuid}><div className="station-logo">{s.favicon?<img src={s.favicon} alt="" onError={e=>{e.currentTarget.style.display='none'}}/>:<span>{s.name.slice(0,1)}</span>}</div><div className="station-info"><b>{s.name}</b><small>{s.country||'Worldwide'} · {s.tags?.split(',')[0]||'Radio'}</small></div><button className="icon-button" aria-label={`Favorite ${s.name}`} onClick={()=>favorite(s)}>{fav?'♥':'♡'}</button><button className="play-button" onClick={()=>play(s)}>Play</button></article>}

  function renderPage(){
    if(page==='Station Directory'||page==='Home')return <><div className="page-head"><div><small>LIVE DIRECTORY</small><h1>{page==='Home'?'Find your next frequency':'Worldwide stations'}</h1></div><button className="secondary" onClick={()=>loadStations(query)}>Refresh</button></div><div className="search-bar"><input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&loadStations(query)} placeholder="Search stations"/><input value={country} onChange={e=>setCountry(e.target.value.toUpperCase())} maxLength={2} placeholder="Country code"/><button onClick={()=>loadStations(query)}>Search</button></div><div className="status-line">{loading?'Loading…':status}</div><div className="station-grid">{stations.map(stationCard)}</div></>
    if(page==='Radio Room')return <><div className="page-head"><div><small>PRIMARY LISTENING ENVIRONMENT</small><h1>{activeModel}</h1></div><button className="secondary" onClick={()=>document.documentElement.requestFullscreen?.()}>Fullscreen</button></div><div className="room-layout"><div className="scene-panel"><WebGLBoundary><RadioScene volume={volume} playing={!audio.current?.paused} onKnob={v=>setVolumeState(v)}/></WebGLBoundary></div><aside className="now-card"><small>NOW PLAYING</small>{station?.favicon&&<img className="now-logo" src={station.favicon} alt=""/>}<h2>{station?.name||'Choose a live station'}</h2><p>{station?.country||'Radio Browser'} · {station?.codec||'Codec pending'} · {station?.bitrate?`${station.bitrate} kbps`:''}</p><div className="transport"><button onClick={next}>‹</button><button className="main-play" onClick={toggle}>{audio.current&&!audio.current.paused?'Ⅱ':'▶'}</button><button onClick={next}>›</button></div><label>Volume <b>{volume}%</b><input type="range" min="0" max="100" value={volume} onChange={e=>setVolumeState(+e.target.value)}/></label><button className="secondary" onClick={()=>station&&favorite(station)}>{station&&favorites.some(x=>x.stationuuid===station.stationuuid)?'Remove favorite':'Add favorite'}</button></aside></div></>
    if(page==='Radio Garage')return <><div className="page-head"><div><small>UGN COLLECTION</small><h1>Radio Garage</h1></div></div><div className="model-grid">{models.map(([name,desc,kind])=><button key={name} className={`model-card ${activeModel===name?'selected':''}`} onClick={()=>setActiveModel(name)}><div className={`model-visual ${kind}`}><span/><b>{name}</b></div><h3>{name}</h3><p>{desc}</p></button>)}</div><div className="settings-panel"><label>UGN lighting <input type="color" value={rgb} onChange={e=>setRgb(e.target.value)}/></label><button className="secondary" onClick={()=>{setActiveModel('Cosmic X1');setRgb('#a855f7')}}>Restore defaults</button></div></>
    if(page==='Audio Lab')return <><div className="page-head"><div><small>SIGNAL PROCESSING</small><h1>Audio Lab</h1></div></div><div className="lab-grid"><section className="eq-panel"><h2>Ten-band equalizer</h2><div className="eq">{['31','62','125','250','500','1K','2K','4K','8K','16K'].map((f,i)=><label key={f}><input aria-label={`${f} Hz equalizer band`} type="range" min="-12" max="12" disabled={audioProcessing==='direct'} value={eq[i]} onChange={e=>setEq(v=>v.map((n,j)=>j===i?+e.target.value:n))}/><span>{f}</span></label>)}</div></section><section className="meter-panel"><h2>Live spectrum</h2><div className="spectrum">{(audioProcessing==='active'?spectrum:eq.map(v=>30+Math.abs(v)*3)).map((v,i)=><i key={i} style={{height:`${Math.max(4,Math.min(100,v))}%`}}/>)}</div><p>{audioProcessing==='active'?`Live audio analysis · ${station?.name||'Active stream'}`:audioProcessing==='direct'?'Direct playback: cross-origin processing unavailable. Equalizer controls are disabled.':'Playback processing is initialized after pressing Play.'}</p></section></div></>
    if(page==='World Explorer')return <><div className="page-head"><div><small>GLOBAL DISCOVERY</small><h1>World Explorer</h1></div></div><div className="world-layout"><div className="globe"><div className="globe-sphere"><div className="orbit-line"/><span>{globeMarkers.length} GEOLOCATED STATIONS</span></div></div><aside className="world-list"><h2>Map stations</h2>{globeMarkers.length?globeMarkers.slice(0,25).map(s=>stationCard(s)):<p>No coordinates returned by the current station search. Browse the directory instead.</p>}</aside></div></>
    if(page==='My Library')return <><div className="page-head"><div><small>PERSONAL COLLECTION</small><h1>My Library</h1></div><button className="secondary" onClick={()=>{const blob=new Blob([JSON.stringify({favorites,eq,activeModel,rgb})],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='ugn-radio-settings.json';a.click()}}>Export settings</button></div><h2>Favorites</h2><div className="station-grid">{favorites.length?favorites.map(stationCard):<p>No saved stations yet.</p>}</div></>
    if(page==='Visualizer')return <><div className="page-head"><div><small>IMMERSIVE DISPLAY</small><h1>Visualizer</h1></div></div><div className="visualizer"><div className="cosmic-orb"/><p>{station?'Ambient mode — audio-reactive spectrum is available only when cross-origin analysis is permitted.':'Connect a station to enable live playback.'}</p></div></>
    if(page==='UGN Live')return <><div className="page-head"><div><small>OFFICIAL UGN NETWORK</small><h1>UGN Live</h1></div></div><div className="live-card"><div className="live-badge">COMING SOON</div><h2>Official UGN broadcasts</h2><p>UGN Gaming Radio, UGN Country, UGN Rock, UGN Electronic, UGN Chill, UGN Retro, UGN Community Radio and Live Events will appear here only after authorized streams are configured.</p></div></>
    if(page==='Settings')return <><div className="page-head"><div><small>APPLICATION</small><h1>Settings</h1></div></div><div className="settings-panel"><label>Theme accent <input type="color" value={accent} onChange={e=>setAccent(e.target.value)}/></label><button className="secondary" onClick={()=>{localStorage.clear();setFavorites([]);setEq([0,0,0,0,0,0,0,0,0,0]);setVolumeState(65)}}>Reset app data</button><p>Favorites and preferences are stored locally. Live radio requires an internet connection.</p></div></>
    return <><div className="page-head"><div><small>UNIVERSAL GAMING NETWORK</small><h1>{page}</h1></div></div><div className="legal-card"><p>{page==='About'?'UGN Radio is an original internet radio experience operated by Universal Gaming Network. “Beyond the Frequency.”':'UGN Radio uses the Radio Browser API to discover station metadata. Browsers may block or restrict streams due to HTTPS, CORS or broadcaster policies.'}</p><a href="https://universalgaming.us/">UGN Website</a><a href="https://discord.universalgaming.us">UGN Discord</a></div></>
  }

  function recoverStream(){
    if(!station || retryCount.current>=3)return
    retryCount.current++
    setStatus(`Reconnecting (${retryCount.current}/3)…`)
    if(recoveryTimer.current)window.clearTimeout(recoveryTimer.current)
    recoveryTimer.current=window.setTimeout(()=>{
      if(!audio.current)return
      audio.current.load()
      void audio.current.play().catch(()=>setStatus('Playback unavailable. Press play to retry.'))
    },1200)
  }

  useEffect(()=>()=>{if(recoveryTimer.current)window.clearTimeout(recoveryTimer.current)},[])

  return <div className="app" style={{'--accent':accent,'--rgb':rgb} as React.CSSProperties}><aside className="sidebar"><button className="brand" onClick={()=>setPage('Home')}><span className="brand-mark">UGN</span><div><b>RADIO</b><small>BEYOND THE FREQUENCY</small></div></button><nav>{pages.map(p=><button key={p} className={page===p?'active':''} onClick={()=>setPage(p)}><span>{p==='Radio Room'? '◉':p==='World Explorer'? '◎':p==='Station Directory'? '≡':p==='Radio Garage'? '▣':p==='Audio Lab'? '⌁':p==='My Library'? '♡':p==='Visualizer'? '✦':p==='UGN Live'? '●':'•'}</span>{p}</button>)}</nav><div className="side-links"><a href="https://universalgaming.us/">UGN Website</a><a href="https://discord.universalgaming.us">Discord</a><a className="ugn-brain-button ugn-discovery-link ugn-discovery-brain" href="https://brain.universalgaming.us/" aria-label="UGN Studios Brain">Brain</a><a className="ugn-brain-button ugn-discovery-link ugn-discovery-galaxy" href="https://galaxy.universalgaming.us/" aria-label="UGN Studios Galaxy">Galaxy</a></div></aside><main className="main"><header className="topbar"><button className="mobile-brand" onClick={()=>setPage('Home')}>UGN RADIO</button><VisitCounter/><div className="connection"><i/> {navigator.onLine?'Network online':'Offline'}</div></header><div className="page"><a className="ugn-brain-button ugn-brain-mobile ugn-discovery-link ugn-discovery-brain" href="https://brain.universalgaming.us/" aria-label="UGN Studios Brain">Brain</a><a className="ugn-brain-button ugn-brain-mobile ugn-discovery-link ugn-discovery-galaxy" href="https://galaxy.universalgaming.us/" aria-label="UGN Studios Galaxy">Galaxy</a>{renderPage()}</div></main><div className="mini-player"><div className="mini-logo">{station?.favicon?<img src={station.favicon} alt=""/>:'UGN'}</div><div className="mini-info"><small>{audio.current&&!audio.current.paused?'LIVE':'PLAYBACK'}</small><b>{station?.name||'Select a station'}</b></div><button onClick={toggle}>{audio.current&&!audio.current.paused?'Ⅱ':'▶'}</button><input aria-label="Volume" type="range" min="0" max="100" value={volume} onChange={e=>setVolumeState(+e.target.value)}/><button className="mute" onClick={()=>{setMuted(v=>{if(audio.current)audio.current.muted=!v;return !v})}}>{muted?'Unmute':'Mute'}</button></div><audio ref={audio} onPlaying={()=>{retryCount.current=0;setStatus('Live · playing')}} onWaiting={()=>setStatus('Buffering…')} onStalled={()=>recoverStream()} onPause={()=>setStatus('Paused')} onError={()=>recoverStream()}/></div>
}
export default App

// Public page visits only; no counter requests in local previews.
function VisitCounter() {
  const production = location.protocol === 'https:' && (location.hostname === 'radio.universalgaming.us' || (location.hostname === 'universal-gaming.github.io' && location.pathname.startsWith('/UGN-Radio/')))
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  useEffect(() => {
    if (!production) return
    const timeout = window.setTimeout(() => setStatus(value => value === 'loading' ? 'unavailable' : value), 10000)
    return () => window.clearTimeout(timeout)
  }, [production])
  if (!production) return null
  return <span id="ugn-visit-counter" title={status === 'unavailable' ? 'Visit counter unavailable' : 'Total page visits, including repeat visits'} style={{display:'inline-flex',alignItems:'center',padding:'4px 7px',border:'1px solid #514373',borderRadius:6,background:'#10162a',color:'#e6edff',font:'600 11px/1.2 system-ui, sans-serif',whiteSpace:'nowrap',pointerEvents:'none'}}><span role="status" hidden={status === 'ready'}>{status === 'loading' ? 'Visits: …' : 'Visits: —'}</span><img id="ugn-visit-badge" alt="Total page visits, including repeat visits" referrerPolicy="no-referrer" src="https://hits.sh/universal-gaming.github.io/UGN-Radio.svg?view=total&style=flat-square&label=Visits&color=4b367f&labelColor=10162a" style={{display:status === 'ready' ? 'block' : 'none',height:20,width:'auto'}} onLoad={() => setStatus('ready')} onError={() => setStatus('unavailable')}/></span>
}
