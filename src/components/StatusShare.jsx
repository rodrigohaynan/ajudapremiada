import { useEffect, useRef, useState } from 'react'
import qrFactory from '../vendor/qrcode.mjs'
import { dataService } from '../services/dataService'
import { money } from './CampaignCard'
import { campaignUrl, PUBLIC_SITE_HOST } from '../config'

const W=1080,H=1920
// Mesma identidade do site: cartela de rifa e canhoto do bilhete.
const C={
  mata:'#0b6b4f',escuro:'#06402f',tinta:'#13261f',tinta2:'#4a5f57',tinta3:'#6b7d76',
  bilhete:'#ffd447',bilheteClaro:'#fff6d1',carimbo:'#c2412d',nevoa:'#eef4f0',
  linha:'#d5e0da',linhaForte:'#b9cbc2',papel:'#ffffff',claro:'#c4ded2'
}
const SERIF="Bitter, Georgia, 'Times New Roman', serif"
const SANS="'DM Sans', system-ui, Arial, sans-serif"
const string=value=>String(value||'')
const round=(ctx,x,y,w,h,r,fill,stroke,lineWidth=3)=>{
  ctx.beginPath();ctx.roundRect(x,y,w,h,r)
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke()}
}
const drawText=(ctx,text,x,y,maxWidth,font,color,align='left')=>{
  ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(string(text),x,y,maxWidth);ctx.textAlign='left'
}
// Quebra o texto em até maxLines linhas (com reticências na última) e devolve quantas usou.
const wrapText=(ctx,text,x,y,maxWidth,lineHeight,maxLines,font,color)=>{
  ctx.font=font;ctx.fillStyle=color
  const words=string(text).split(/\s+/).filter(Boolean),lines=[]
  let line=''
  for(const word of words){
    const test=line?line+' '+word:word
    if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word}else line=test
  }
  if(line)lines.push(line)
  const shown=lines.slice(0,maxLines)
  if(lines.length>maxLines){
    let last=shown[maxLines-1]
    while(last&&ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1)
    shown[maxLines-1]=last.trimEnd()+'…'
  }
  shown.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight))
  return Math.max(1,shown.length)
}
async function loadFonts(){
  if(!document.fonts?.load)return
  try{
    await Promise.all([
      document.fonts.load('800 56px Bitter'),document.fonts.load('600 24px Bitter'),
      document.fonts.load('400 26px "DM Sans"'),document.fonts.load('700 26px "DM Sans"')
    ])
  }catch{}
}
const loadImage=url=>new Promise((resolve,reject)=>{
  const img=new Image();img.crossOrigin='anonymous'
  img.onload=()=>resolve(img);img.onerror=reject;img.src=url
})
// Foto inteira (contain) sobre um fundo desfocado da própria foto, como no site.
async function drawCover(ctx,url,x,y,w,h,fallback){
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
  ctx.fillStyle=C.nevoa;ctx.fillRect(x,y,w,h)
  try{
    if(!url)throw new Error('sem capa')
    const img=await loadImage(url)
    const iw=img.naturalWidth,ih=img.naturalHeight
    const cover=Math.max(w/iw,h/ih)*1.15
    if('filter' in ctx)ctx.filter='blur(28px) saturate(1.15)'
    ctx.drawImage(img,x+(w-iw*cover)/2,y+(h-ih*cover)/2,iw*cover,ih*cover)
    ctx.filter='none'
    if(!('filter' in ctx)){ctx.fillStyle='rgba(238,244,240,.55)';ctx.fillRect(x,y,w,h)}
    const fit=Math.min(w/iw,h/ih)
    ctx.drawImage(img,x+(w-iw*fit)/2,y+(h-ih*fit)/2,iw*fit,ih*fit)
  }catch{
    ctx.fillStyle=C.mata;ctx.fillRect(x,y,w,h)
    drawText(ctx,fallback||'♥',x+w/2,y+h/2+50,w,'400 140px '+SANS,'#ffffff','center')
  }
  ctx.restore()
}
function drawQr(ctx,url,x,y,size){
  const qr=qrFactory(0,'M');qr.addData(url);qr.make()
  const cells=qr.getModuleCount(),moduleSize=size/(cells+6)
  round(ctx,x,y,size,size,18,C.papel)
  ctx.fillStyle=C.tinta
  for(let row=0;row<cells;row++)for(let col=0;col<cells;col++){
    if(qr.isDark(row,col))ctx.fillRect(x+(col+3)*moduleSize,y+(row+3)*moduleSize,moduleSize+.2,moduleSize+.2)
  }
}
// Marca de "carimbo" igual à da cartela do site.
function stamp(ctx,cx,cy,rx,ry){
  ctx.save();ctx.globalAlpha=.85;ctx.strokeStyle=C.carimbo;ctx.lineWidth=3.5
  ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,-12*Math.PI/180,0,Math.PI*2);ctx.stroke();ctx.restore()
}
function drawGrid(ctx,statuses,quantity,x,y,w,maxH){
  // Esta arte pública NÃO diferencia pagamento confirmado de reserva.
  if(quantity<=160){
    const cols=10,rows=Math.ceil(quantity/cols),gap=8
    const cellW=(w-(cols-1)*gap)/cols
    const cellH=Math.min(48,(maxH-(rows-1)*gap)/rows)
    const size=Math.round(Math.max(15,Math.min(22,cellH*.5)))
    for(let i=0;i<quantity;i++){
      const cx=x+(i%cols)*(cellW+gap),cy=y+Math.floor(i/cols)*(cellH+gap)
      const taken=statuses[i]==='unavailable'
      round(ctx,cx,cy,cellW,cellH,6,taken?C.nevoa:C.papel,taken?C.linha:C.linhaForte,2)
      drawText(ctx,String(i+1).padStart(quantity>99?3:2,'0'),cx+cellW/2,cy+cellH/2+size*.36,cellW-6,
        '600 '+size+'px '+SERIF,taken?'#a9b8b1':C.tinta,'center')
      if(taken)stamp(ctx,cx+cellW/2,cy+cellH/2,Math.min(cellW,cellH*1.6)/2-5,cellH/2-5)
    }
    return rows*cellH+(rows-1)*gap
  }
  // Muitos números: resumo no lugar da grade.
  const free=statuses.map((st,i)=>st==='available'?i+1:null).filter(Boolean)
  drawText(ctx,'São '+quantity+' números nesta campanha.',x,y+40,w,'700 34px '+SERIF,C.tinta)
  drawText(ctx,'Alguns números livres:',x,y+96,w,'400 28px '+SANS,C.tinta2)
  const preview=free.slice(0,24)
  preview.forEach((n,i)=>{
    const cx=x+(i%6)*(w/6),cy=y+130+Math.floor(i/6)*66
    round(ctx,cx,cy,w/6-10,54,6,C.papel,C.linhaForte,2)
    drawText(ctx,String(n).padStart(String(quantity).length,'0'),cx+(w/6-10)/2,cy+37,w/6-16,'600 24px '+SERIF,C.tinta,'center')
  })
  drawText(ctx,'Veja a grade completa no site.',x,y+130+Math.ceil(preview.length/6)*66+40,w,'400 26px '+SANS,C.tinta2)
  return Math.min(maxH,130+Math.ceil(preview.length/6)*66+60)
}
const dateBR=value=>value?new Intl.DateTimeFormat('pt-BR').format(new Date(value+'T12:00:00')):''
async function makeImage(campaign,statusRows){
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas indisponível.')
  await loadFonts()
  const url=campaignUrl(campaign.slug)
  const now=Date.now()
  const quantity=Number(campaign.quantity)||0
  const lookup=new Map(statusRows.map(x=>[Number(x.number),x]))
  const statuses=Array.from({length:quantity},(_,i)=>{
    const row=lookup.get(i+1)
    return row?.status==='paid'||(row?.status==='reserved'&&Date.parse(row.reserved_until)>now)
      ? 'unavailable' : 'available'
  })
  const unavailable=statuses.filter(st=>st==='unavailable').length
  const available=quantity-unavailable

  // fundo e marca
  ctx.fillStyle=C.escuro;ctx.fillRect(0,0,W,H)
  const mx=60,my=56
  round(ctx,mx,my,84,62,10,C.bilhete)
  ctx.fillStyle=C.escuro
  for(const nx of [mx,mx+84]){ctx.beginPath();ctx.arc(nx,my+31,11,0,Math.PI*2);ctx.fill()}
  drawText(ctx,'♥',mx+42,my+44,60,'400 34px '+SANS,C.escuro,'center')
  ctx.font='800 44px '+SERIF;ctx.fillStyle='#ffffff';ctx.fillText('Ajude',166,my+46)
  const wAjude=ctx.measureText('Ajude ').width
  ctx.font='400 44px '+SERIF;ctx.fillStyle='#a9cfc0';ctx.fillText('e',166+wAjude,my+46)
  const wE=ctx.measureText('e ').width
  ctx.font='800 44px '+SERIF;ctx.fillStyle='#ffffff';ctx.fillText('Ganhe',166+wAjude+wE,my+46)
  drawText(ctx,'Escolha seu número e ajude uma causa.',W-60,my+44,420,'400 24px '+SANS,C.claro,'right')

  // cartela
  const cx=60,cw=W-120,cy=172,pad=36,inner=cw-pad*2
  const stubH=150,qrBlock=300
  const cardBottom=H-qrBlock-64
  round(ctx,cx+16,cy+16,cw,cardBottom-cy,10,C.mata)
  round(ctx,cx,cy,cw,cardBottom-cy,10,C.papel,C.tinta,4)
  let y=cy+pad+22
  drawText(ctx,'Cartela',cx+pad,y,inner,'500 26px '+SANS,C.tinta3)
  y+=58
  const titleLines=wrapText(ctx,campaign.title,cx+pad,y,inner,64,2,'800 56px '+SERIF,C.tinta)
  y+=(titleLines-1)*64+48
  if(campaign.prizes?.[0])wrapText(ctx,'Prêmio: '+campaign.prizes[0],cx+pad,y,inner,38,1,'400 30px '+SANS,C.tinta2)
  y+=30
  ctx.fillStyle=C.tinta;ctx.fillRect(cx,y,cw,4)
  y+=4
  const stubTop=cardBottom-stubH
  const gridSpace=quantity<=160?Math.min(720,Math.ceil(quantity/10)*56):430
  const coverH=Math.max(220,Math.min(430,stubTop-y-gridSpace-64))
  await drawCover(ctx,campaign.coverImage,cx+2,y,cw-4,coverH,campaign.emoji)
  ctx.fillStyle=C.tinta;ctx.fillRect(cx,y+coverH,cw,4)
  y+=coverH+4+30
  drawGrid(ctx,statuses,quantity,cx+pad,y,inner,stubTop-y-30)

  // linha picotada e canhoto
  round(ctx,cx+2,stubTop,cw-4,stubH-2,[0,0,8,8],C.bilheteClaro)
  ctx.save();ctx.strokeStyle=C.tinta;ctx.lineWidth=4;ctx.setLineDash([14,10])
  ctx.beginPath();ctx.moveTo(cx,stubTop);ctx.lineTo(cx+cw,stubTop);ctx.stroke();ctx.restore()
  // entalhes do picote: só a metade de dentro da cartela aparece
  ctx.save();ctx.beginPath();ctx.rect(cx,cy,cw,cardBottom-cy);ctx.clip()
  for(const nx of [cx,cx+cw]){
    ctx.beginPath();ctx.arc(nx,stubTop,20,0,Math.PI*2);ctx.fillStyle=C.escuro;ctx.fill()
    ctx.strokeStyle=C.tinta;ctx.lineWidth=4;ctx.stroke()
  }
  ctx.restore()
  const draw=campaign.drawType==='date'&&campaign.drawDate?dateBR(campaign.drawDate):'Ao completar'
  const cols=[[money(campaign.price),'por número'],[String(available),available===1?'número livre':'números livres'],[draw,'sorteio']]
  const colW=cw/3
  cols.forEach(([value,label],i)=>{
    const colX=cx+colW*i+colW/2
    drawText(ctx,value,colX,stubTop+70,colW-24,'800 42px '+SERIF,C.tinta,'center')
    drawText(ctx,label,colX,stubTop+112,colW-24,'400 26px '+SANS,C.tinta2,'center')
    if(i){ctx.fillStyle='#e9dca7';ctx.fillRect(cx+colW*i,stubTop+24,2,stubH-48)}
  })

  // QR e link
  const qy=cardBottom+56,qs=228
  drawQr(ctx,url,60,qy,qs)
  drawText(ctx,'Aponte a câmera',320,qy+62,700,'800 46px '+SERIF,'#ffffff')
  drawText(ctx,'para escolher seus números',320,qy+112,700,'400 32px '+SANS,C.claro)
  drawText(ctx,PUBLIC_SITE_HOST+'/campanha/',320,qy+170,700,'700 27px '+SANS,C.bilhete)
  wrapText(ctx,campaign.slug,320,qy+208,700,34,1,'700 27px '+SANS,C.bilhete)
  const stampAt=new Date(now).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
  drawText(ctx,'Números de '+stampAt+'. Confira no site antes de reservar.',60,H-34,W-120,'400 24px '+SANS,'#a9cfc0')
  
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png',.94))
  if(!blob)throw new Error('Não foi possível gerar a arte.')
  return {blob,url}
}

export default function StatusShare({campaign}){
  const [working,setWorking]=useState(false)
  const [preview,setPreview]=useState('')
  const [result,setResult]=useState(null)
  const [notice,setNotice]=useState('')
  const previewRef=useRef(null)
  useEffect(()=>()=>{if(previewRef.current)URL.revokeObjectURL(previewRef.current)},[])
  const create=async()=>{
    setWorking(true);setNotice('')
    try{
      const rows=await dataService.listNumberStatuses(campaign.id)
      const output=await makeImage(campaign,rows)
      if(previewRef.current)URL.revokeObjectURL(previewRef.current)
      const p=URL.createObjectURL(output.blob)
      previewRef.current=p;setPreview(p);setResult(output)
      setNotice('Arte criada com a situação dos números neste momento.')
    }catch(e){setNotice(e.message||'Falha ao gerar a imagem.')}
    finally{setWorking(false)}
  }
  const download=()=>{
    if(!result)return
    const a=document.createElement('a');a.href=preview;a.download='status-ajude-e-ganhe-'+campaign.slug+'.png';a.click()
  }
  const copyLink=async()=>{
    if(!result)return
    try{await navigator.clipboard.writeText(result.url);setNotice('Link da campanha copiado. No WhatsApp, use a figurinha de link no Status.')}
    catch{setNotice(result.url)}
  }
  const share=async()=>{
    if(!result)return
    const file=new File([result.blob],'status-ajude-e-ganhe.png',{type:'image/png'})
    if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){
      try{await navigator.share({files:[file],title:campaign.title,text:'Acesse a campanha: '+result.url})}
      catch(e){if(e.name!=='AbortError')setNotice('Compartilhamento não disponível. Baixe a imagem e publique pelo WhatsApp.')}
    }else{download();setNotice('Imagem baixada. Abra o Status no WhatsApp, selecione a imagem e adicione uma figurinha de link.')}
  }
  return <section className="statusShare">
    <h3>Divulgue no Status do WhatsApp</h3>
    <p>Gere uma imagem com números <b>disponíveis e indisponíveis</b>, sem revelar quais estão reservados ou pagos. Inclui valor, QR Code e endereço da campanha. Qualquer visitante pode compartilhar.</p>
    <button className="btn primary" type="button" onClick={create} disabled={working}>{working?'Gerando arte…':'Gerar imagem para Status'}</button>
    {preview&&<div className="statusSharePreview">
      <img src={preview} alt="Prévia da arte com números e QR Code para WhatsApp Status" />
      <div className="statusShareActions">
        <button type="button" className="btn primary" onClick={share}>Compartilhar imagem</button>
        <button type="button" className="btn ghost" onClick={download}>Baixar imagem</button>
        <button type="button" className="btn ghost" onClick={copyLink}>Copiar link</button>
      </div>
    </div>}
    <small>O Status é uma imagem estática. Quem vê depois deve conferir os números no site. Para deixar o link clicável, adicione a figurinha “Link” no editor do Status do WhatsApp.</small>
    {notice&&<p role="status" className="statusNotice">{notice}</p>}
  </section>
}
