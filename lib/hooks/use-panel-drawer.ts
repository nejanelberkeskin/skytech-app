"use client";
import { useEffect, useRef } from "react";
/** Mobile drawer: Escape, focus trap/restore, background inert and scroll lock. Desktop navigation stays ordinary. */
export function usePanelDrawer(open:boolean,close:()=>void){
 const drawer=useRef<HTMLElement>(null),dismiss=useRef(close);
 useEffect(()=>{dismiss.current=close;},[close]);
 useEffect(()=>{
  const node=drawer.current;if(!open||!node)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const siblings=Array.from(node.parentElement?.children??[]).filter((n):n is HTMLElement=>n instanceof HTMLElement&&n!==node&&!n.contains(node)&&!n.hasAttribute("data-panel-backdrop"));
  const states=siblings.map(n=>n.inert);siblings.forEach(n=>{n.inert=true;});
  const overflow=document.body.style.overflow;document.body.style.overflow="hidden";
  const focusable=()=>Array.from(node.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex="0"]')).filter(n=>n.getClientRects().length>0);
  (focusable()[0]??node).focus();
  const key=(e:KeyboardEvent)=>{
   if(e.key==="Escape"){e.preventDefault();dismiss.current();}
   if(e.key!=="Tab")return;
   const list=focusable(),first=list[0],last=list.at(-1);
   if(!first){e.preventDefault();node.focus();return;}
   if(e.shiftKey&&(document.activeElement===first||!node.contains(document.activeElement))){e.preventDefault();last?.focus();}
   else if(!e.shiftKey&&(document.activeElement===last||!node.contains(document.activeElement))){e.preventDefault();first.focus();}
  };
  const media=window.matchMedia("(min-width: 1024px)"),resize=()=>{if(media.matches)dismiss.current();};
  document.addEventListener("keydown",key);media.addEventListener("change",resize);
  return()=>{document.removeEventListener("keydown",key);media.removeEventListener("change",resize);siblings.forEach((n,i)=>{n.inert=states[i];});document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
 },[open]);
 return drawer;
}
