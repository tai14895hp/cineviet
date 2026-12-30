(() => {
  'use strict';
  const el = id => document.getElementById('seo-'+id);
  const normalize = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
  const groups = {
    'Tất cả URL': () => true,
    'Đã sửa tiêu đề': r => !!r.before.title,
    'Đã sửa mô tả': r => !!r.before.meta_description,
    'Cần xem lại': r => r.issues.length > 0
  };
  let rows = [], visible = [], page = 0;
  const size = 20;
  function node(tag, text, style='') {
    const n = document.createElement(tag);
    n.textContent = text;
    n.className = style;
    return n;
  }

  function render() {
    const start = page*size;
    el('list').replaceChildren(...visible.slice(start,start+size).map(r=>{
      const box = node('details','','rounded-xl bg-surface-container p-4 text-sm');
      const summary = node('summary',r.title || r.slug,'font-bold cursor-pointer');
      const label = r.issues.join(' · ') || (Object.keys(r.before).length ? 'Đã tự sửa' : 'Đạt');
      summary.append(node('div',label,r.issues.length?'text-xs text-amber-400':'text-xs text-emerald-400'));
      box.append(summary);
      const link = node('a',r.slug,'text-primary');
      if (/^[a-z0-9-]+$/.test(r.slug)) {
        link.href='/'+r.slug;
        link.target='_blank';
        link.rel='noopener';
      }
      box.append(link,node('p','H1 · '+r.h1));
      for (const [field,label] of [['title','Tiêu đề'],['meta_description','Mô tả']]) {
        if (r.before[field]) box.append(node('p',label+' gốc · '+r.before[field],'mt-2 text-on-surface-variant'));
        box.append(node('p',label+' hiện tại · '+r[field],'mt-2'));
      }
      return box;
    }));
    el('page').textContent=visible.length+' URL · Trang '+(page+1)+' / '+Math.max(1,Math.ceil(visible.length/size));
    el('prev').disabled=page===0;
    el('next').disabled=start+size>=visible.length;
    el('export').disabled=!visible.length;
  }
  function filter() {
    const query=normalize(el('query').value.trim());
    const mode=el('filter').value;
    const matches=groups[mode] || (r=>r.issues.includes(mode));
    visible=rows.filter(r=>matches(r)&&normalize(r.slug+' '+r.title).includes(query));
    page=0;
    render();
  }
  async function load() {
    if (el('refresh').disabled) return;
    el('refresh').disabled=true;
    el('status').textContent='Đang kiểm tra sitemap…';
    try {
      const result=await window.API.request('/api/admin/seo-studio');
      if (!result?.status) throw new Error(result?.message || 'Không tải được SEO Studio');
      const data=result.data;
      rows=data.rows;
      el('status').textContent=(data.enabled?'Tự sửa đang bật':'Tự sửa đang tắt')+' · Nạp kế hoạch lúc '+new Date(data.loadedAt).toLocaleString('vi-VN')+' · Giữ nguyên CSV gốc. Chọn trang để so sánh.';
      const modes=[...Object.keys(groups),...new Set(rows.flatMap(r=>r.issues))];
      el('filter').replaceChildren(...modes.map(m=>new Option(m,m)));
      el('cards').replaceChildren(...Object.entries(groups).map(([name,test])=>{
        const b=node('button',name,'text-left rounded-xl bg-surface-container p-4 text-sm');
        b.append(node('div',rows.filter(test).length.toLocaleString('vi-VN'),'text-2xl font-bold text-primary'));
        b.onclick=()=>{el('query').value='';el('filter').value=name;filter();};
        return b;
      }));
      filter();
    } catch (err) {
      rows=[];
      el('cards').replaceChildren();
      el('status').textContent=err.message;
      filter();
    } finally { el('refresh').disabled=false; }
  }
  el('export').onclick=()=>{
    const quote=v=>'"'+String(v).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"';
    const lines=visible.map(r=>[r.slug,r.kind,r.before.title||r.title,r.title,r.before.meta_description||r.meta_description,r.meta_description,r.issues.join(' | ')].map(quote).join(','));
    const a=node('a','');
    a.href=URL.createObjectURL(new Blob(['\ufeffslug,kind,title_before,title,description_before,description,issues\r\n'+lines.join('\r\n')],{type:'text/csv'}));
    a.download='cineviet-seo.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  };
  el('query').oninput=el('filter').onchange=filter;
  el('prev').onclick=()=>{if(page>0){page--;render();}};
  el('next').onclick=()=>{if((page+1)*size<visible.length){page++;render();}};
  el('refresh').onclick=load;
  document.querySelector('[data-tab="tab-seo"]').addEventListener('click',load);
})();
