'use strict';
// These functions run only inside the dedicated Facebook WebContents isolated world.
function dom({action,data}){
  const visible=e=>!!(e&&e.getClientRects().length&&!e.closest('[aria-hidden="true"]')&&getComputedStyle(e).visibility==='visible');
  const all=(sel,root=document)=>[...root.querySelectorAll(sel)].filter(visible);
  const label=e=>(e.getAttribute('aria-label')||e.innerText||'').replace(/\s+/g,' ').trim();
  const only=(nodes)=>nodes.length===1?nodes[0]:null;
  const buttons=(regex,root=document)=>all('button,[role="button"]',root).filter(e=>!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&regex.test(label(e)));
  const dialog=()=>only(all('[role="dialog"]'));
  if(action==='prepareSearch'){
    const input=only(all('input, [role="combobox"]').filter(e=>/search facebook/i.test(e.getAttribute('aria-label')||e.getAttribute('placeholder')||'')));
    if(!input)return false;input.focus();if(input.select)input.select();return document.activeElement===input;
  }
  if(action==='groupsFilter'){
    const links=all('a,[role="tab"]').filter(e=>/^groups$/i.test(label(e)));
    const exact=links.filter(e=>e.href&&new URL(e.href).pathname.startsWith('/search/groups'));
    const picked=only(exact.length?exact:links);if(!picked)return false;picked.click();return true;
  }
  if(action==='results')return all('a[href*="/groups/"]').slice(0,180).map(a=>({url:a.href,name:label(a).slice(0,140)}));
  if(action==='openComposer'){
    if(dialog())return false;
    const root=only(all('[role="main"]'));if(!root)return false;
    const re=/^(write something(?:…|\.\.\.)?|create (?:a )?post)$/i;
    let candidates=buttons(re,root);
    if(!candidates.length)candidates=all('span',root).filter(e=>e.children.length===0&&re.test(label(e)));
    const e=only(candidates);if(!e)return false;e.click();return true;
  }
  if(action==='focusPost'){
    const box=dialog();if(!box||!/create (?:a )?post/i.test(box.innerText||''))return false;
    const e=only(all('[contenteditable="true"]',box));if(!e||(e.innerText||'').trim())return false;e.focus();return document.activeElement===e;
  }
  if(action==='submitPost'){
    const box=dialog();if(!box||!/create (?:a )?post/i.test(box.innerText||''))return false;
    const edit=only(all('[contenteditable="true"]',box)),btn=only(buttons(/^post$/i,box));
    if(!edit||!btn||(edit.innerText||'').replace(/\s+/g,' ').trim()!==data.text.replace(/\s+/g,' ').trim())return false;
    btn.click();return true;
  }
  if(action==='postStatus'){
    const texts=all('[role="status"],[role="alert"]').map(label);
    return texts.find(x=>/^(your post was published[.!]?|post published[.!]?|(?:your )?post (?:has been )?submitted for approval[.!]?|your post is pending approval[.!]?)$/i.test(x))||'';
  }
  if(action==='membership'){
    if(buttons(/^(cancel (?:join )?request|requested|membership pending)$/i).length===1)return 'Join request pending';
    if(buttons(/^(joined|member|leave group)$/i).length===1)return 'Already a member';
    if(dialog())return 'Group prompt needs your input';
    return '';
  }
  if(action==='submitJoin'){
    if(dialog())return false;
    const btn=only(buttons(/^join group$/i));if(!btn)return false;btn.click();return true;
  }
  return null;
}
module.exports={dom};
