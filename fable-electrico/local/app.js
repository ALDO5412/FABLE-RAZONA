'use strict';
const records=[];
const $=id=>document.getElementById(id);
const status=message=>{$('status').textContent=message};
function valid(r){return r&&typeof r==='object'&&!Array.isArray(r)&&typeof r.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(r.id)&&typeof r.matter==='string'&&r.matter.length<=100&&typeof r.facts==='string'&&r.facts.length<=30000&&typeof r.question==='string'&&r.question.length<=10000}
function render(){
 const target=$('cases');target.replaceChildren();
 if(!records.length){const p=document.createElement('p');p.textContent='Sin fichas en esta sesión.';target.append(p)}
 records.forEach((r,i)=>{const card=document.createElement('article');card.className='case';const h=document.createElement('h3');h.textContent=r.id+' · '+r.matter;card.append(h);
 for(const [label,value] of [['Antecedentes',r.facts],['Pregunta jurídica',r.question]]){const heading=document.createElement('strong');heading.textContent=label;const p=document.createElement('p');p.textContent=value;card.append(heading,p)}
 const del=document.createElement('button');del.type='button';del.textContent='Eliminar ficha';del.addEventListener('click',()=>{records.splice(i,1);render()});card.append(del);target.append(card)})
}
$('caseForm').addEventListener('submit',e=>{e.preventDefault();const r={id:$('caseId').value.trim(),matter:$('matter').value,facts:$('facts').value,question:$('question').value};if(!valid(r)){status('Ficha inválida');return}if(records.some(x=>x.id===r.id)){status('Identificador duplicado');return}records.push(r);e.target.reset();render();status('Ficha agregada solo en memoria de esta pestaña')});
$('export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({schema:'fable-electrico-local-v1',records},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='fable-electrico-local.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Exportación solicitada')});
$('import').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>2000000){status('Archivo demasiado grande');return}try{const data=JSON.parse(await file.text());if(data.schema!=='fable-electrico-local-v1'||!Array.isArray(data.records)||data.records.length>100||!data.records.every(valid)||new Set(data.records.map(x=>x.id)).size!==data.records.length)throw Error();records.splice(0,records.length,...data.records.map(x=>({id:x.id,matter:x.matter,facts:x.facts,question:x.question})));render();status('Importación local completada')}catch{status('Archivo inválido; no se modificaron las fichas')}finally{e.target.value=''}});
$('clear').addEventListener('click',()=>{if(confirm('¿Borrar todas las fichas de esta sesión?')){records.length=0;render();status('Sesión borrada')}});
render();
