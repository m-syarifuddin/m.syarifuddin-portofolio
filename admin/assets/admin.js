let csrfToken="";
const $=s=>document.querySelector(s);
async function api(url,options={}){
  const headers={"x-csrf-token":csrfToken,...(options.headers||{})};
  if(options.body && !(options.body instanceof FormData)) headers["content-type"]="application/json";
  const r=await fetch(url,{...options,headers});
  const body=await r.json().catch(async()=>{const text=await r.text().catch(()=> "");return text?{error:text}:{}});
  if(!r.ok) throw new Error(body.error||"Permintaan gagal");
  return body;
}
async function session(){
  const data=await api("/api/auth/session");
  if(data.authenticated){
    csrfToken=(await api("/api/csrf")).csrfToken;
    $("#login-view").hidden=true;$("#app-view").hidden=false;openPage("dashboard");
  }
}
$("#login-form").addEventListener("submit",async e=>{
  e.preventDefault();
  $("#login-error").textContent="";
  try{
    const body=new FormData(e.target);
    const data=await api("/api/auth/login",{method:"POST",body:JSON.stringify({username:body.get("username"),password:body.get("password")})});
    csrfToken=data.csrfToken;$("#login-view").hidden=true;$("#app-view").hidden=false;openPage("dashboard");
  }catch(error){$("#login-error").textContent=error.message}
});

$("#logout").addEventListener("click",async()=>{try{await api("/api/auth/logout",{method:"POST"})}finally{location.reload()}});
$("#menu-toggle").addEventListener("click",()=>$(".sidebar").classList.toggle("open"));
document.querySelectorAll("[data-page]").forEach(button=>button.addEventListener("click",()=>openPage(button.dataset.page)));

function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function uploadPicker(target,category,value="",kind="image"){
  const accept=kind==="document"?".pdf,application/pdf":"image/*";
  const preview=kind==="image"?`<div class="upload-preview-wrap"><span>Pratinjau gambar</span><img class="upload-preview" data-image-preview-for="${target}" src="${escapeHtml(value)}" alt="Pratinjau gambar"${value?"":" hidden"}></div>`:"";
  return `<div class="file-picker"><input type="file" accept="${accept}" data-upload-for="${target}" data-upload-category="${category}" data-upload-kind="${kind}"><small data-upload-status>${kind==="document"?"Pilih file PDF":"Pilih gambar"}</small></div>${preview}`;
}
function wireUploads(container){
  const previews=new Map([...container.querySelectorAll("[data-image-preview-for]")].map(preview=>[preview.dataset.imagePreviewFor,preview]));
  const setPreview=(target,url)=>{
    const preview=previews.get(target);
    if(!preview)return;
    if(!url){preview.removeAttribute("src");preview.hidden=true;return}
    preview.src=url;preview.hidden=false;
  };
  previews.forEach((preview,target)=>{
    const field=container.elements.namedItem(target);
    if(field)field.addEventListener("input",()=>setPreview(target,field.value.trim()));
    preview.addEventListener("error",()=>{preview.hidden=true});
    preview.addEventListener("load",()=>{preview.hidden=false});
  });
  container.querySelectorAll("[data-upload-for]").forEach(input=>input.addEventListener("change",async()=>{
    const file=input.files[0];if(!file)return;
    const status=input.parentElement.querySelector("[data-upload-status]");
    const target=input.form.elements.namedItem(input.dataset.uploadFor);
    let localPreviewUrl="";
    if(input.dataset.uploadKind==="image"){
      localPreviewUrl=URL.createObjectURL(file);
      setPreview(input.dataset.uploadFor,localPreviewUrl);
    }
    status.textContent=`Mengunggah ${file.name}...`;
    try{
      const uploadInfo=await api(`/api/upload/${input.dataset.uploadCategory}`,{
        method:"POST",
        body:JSON.stringify({originalName:file.name,mimeType:file.type})
      });
      let result=uploadInfo;
      if(uploadInfo.directUpload){
        const response=await fetch(uploadInfo.signedUrl,{
          method:"PUT",
          credentials:"omit",
          headers:{
            apikey:uploadInfo.publicKey,
            authorization:`Bearer ${uploadInfo.publicKey}`,
            "cache-control":"max-age=3600",
            "content-type":file.type
          },
          body:file
        });
        const responseBody=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(responseBody.message||responseBody.error||"Upload ke penyimpanan gagal");
      }else{
        const formData=new FormData();formData.append("file",file);
        result=await api(`/api/upload/${input.dataset.uploadCategory}`,{method:"POST",body:formData});
      }
      target.value=result.url;
      target.dispatchEvent(new Event("input",{bubbles:true}));
      status.textContent=`Berhasil diunggah: ${file.name}`;
      if(input.dataset.uploadKind==="image"){
        URL.revokeObjectURL(localPreviewUrl);
        setPreview(input.dataset.uploadFor,result.url);
      }
    }catch(error){
      if(localPreviewUrl)URL.revokeObjectURL(localPreviewUrl);
      setPreview(input.dataset.uploadFor,target.value.trim());
      status.textContent=error.message;input.value="";
    }
  }));
}
async function openPage(page){
  document.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  const pageTitles={dashboard:"Dasbor",profile:"Profil",skills:"Keahlian",education:"Pendidikan",projects:"Proyek",experience:"Pengalaman",contact:"Kontak",messages:"Pesan Masuk",settings:"Pengaturan Website",backup:"Cadangan & Pemulihan"};
  $(".sidebar").classList.remove("open");$("#page-title").textContent=pageTitles[page]||page;
  if(page==="dashboard") return dashboard();
  if(page==="messages") return messagesPage();
  if(["profile","contact","settings"].includes(page)) return objectPage(page);
  if(page==="backup") return backupPage();
  return collectionPage(page);
}
async function dashboard(){
  $("#content").innerHTML='<div class="loading">Memuat...</div>';
  const data=await api("/api/dashboard");
  const icons={projects:"▣",skills:"✳",education:"▤",experience:"◷",contact:"✉"};
  const titles={projects:"Proyek",skills:"Keahlian",education:"Pendidikan",experience:"Pengalaman",contact:"Pesan"};
  $("#content").innerHTML=`<div class="dashboard-welcome"><div><h1>Selamat datang, ${escapeHtml(data.profile.shortName||data.profile.name)}!</h1><p>Ringkasan konten portofolio Anda.</p></div><div class="welcome-badge">✦</div></div>
    <h2 class="section-heading">Ringkasan konten</h2>
    <div class="cards">${Object.entries(data.totals).map(([key,value])=>`<article class="stat-card"><span class="stat-icon">${icons[key]||"•"}</span><div><span class="stat-label">${titles[key]||key}</span><b class="stat-value">${value}</b></div></article>`).join("")}
    <article class="stat-card website"><span class="stat-icon">◎</span><div><span class="stat-label">Profil website</span><b class="stat-value">${escapeHtml(data.profile.name)}</b></div></article></div>
    <div class="dashboard-bottom"><section class="panel"><h2>Tindakan cepat</h2><div class="quick-links">
      <button class="quick-link" data-shortcut="projects">＋ Tambah atau ubah proyek</button><button class="quick-link" data-shortcut="skills">✳ Kelola keahlian</button>
      <button class="quick-link" data-shortcut="messages">✉ Lihat pesan masuk (${data.totals.contact})</button><button class="quick-link" data-shortcut="profile">◉ Edit profil</button><button class="quick-link" data-shortcut="settings">⚙ Pengaturan website</button>
    </div></section><section class="panel"><h2>Ringkasan profil</h2><div class="profile-summary"><strong>${escapeHtml(data.profile.name)}</strong>${escapeHtml(data.profile.profession||"")}<br>${escapeHtml(data.profile.email||"")}</div></section></div>`;
  document.querySelectorAll("[data-shortcut]").forEach(button=>button.onclick=()=>openPage(button.dataset.shortcut));
}
async function messagesPage(){
  $("#content").innerHTML='<div class="loading">Memuat pesan...</div>';
  try{
    const messages=await api("/api/contact/messages");
    if(!Array.isArray(messages))throw new Error("Format data pesan tidak valid");
    const sorted=[...messages].sort((a,b)=>{
      const dateA=Date.parse(a.createdAt||a.created_at||"")||0;
      const dateB=Date.parse(b.createdAt||b.created_at||"")||0;
      return dateB-dateA;
    });
    const cards=sorted.map(message=>{
      const receivedAt=message.createdAt||message.created_at||"";
      const receivedDate=new Date(receivedAt);
      const dateLabel=receivedAt&&!Number.isNaN(receivedDate.getTime())
        ?receivedDate.toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})
        :"Waktu tidak tersedia";
      const email=String(message.email||"");
      return `<article class="message-card"><div class="message-card-top"><div><h2>${escapeHtml(message.name||"Tanpa nama")}</h2><div class="message-sender">${email?`<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`:"<span>Email tidak tersedia</span>"}${message.phone?`<span>${escapeHtml(message.phone)}</span>`:""}</div></div><time datetime="${escapeHtml(receivedAt)}">${escapeHtml(dateLabel)}</time></div><p class="message-content">${escapeHtml(message.message||"")}</p></article>`;
    }).join("");
    $("#content").innerHTML=`<div class="messages-heading"><div><h1>Pesan dari pengunjung</h1><p>${sorted.length} pesan diterima melalui formulir kontak.</p></div><button id="refresh-messages" type="button">Muat ulang</button></div>${cards?`<div class="messages-list">${cards}</div>`:'<div class="panel empty messages-empty"><span>✉</span><strong>Belum ada pesan masuk</strong><p>Pesan dari formulir kontak akan muncul di sini.</p></div>'}`;
  }catch(error){
    $("#content").innerHTML=`<div class="panel messages-error"><h2>Pesan gagal dimuat</h2><p>${escapeHtml(error.message)}</p><button id="refresh-messages" type="button">Coba lagi</button></div>`;
  }
  $("#refresh-messages").onclick=()=>messagesPage();
}
const fields={
  profile:[["name","Nama"],["shortName","Nama singkat"],["profession","Profesi"],["description","Deskripsi"],["photo","Foto"],["heroImage","Gambar utama"],["email","Email"],["phone","Telepon"],["location","Lokasi"],["resume","CV / Resume"],["socialLinkedin","LinkedIn"],["socialGithub","GitHub"],["socialTwitter","Twitter / X"],["socialTelegram","Telegram"],["socialInstagram","Instagram"],["socialDev","Dev.to"]],
  contact:[["email","Email"],["phone","Telepon"],["address","Alamat"]],
  settings:[["title","Judul website"],["description","Deskripsi SEO"],["keywords","Kata kunci SEO"],["favicon","Ikon website"],["logo","Logo"],["footerText","Teks footer"],["copyright","Hak cipta"]]
};
const uploadFields={
  profile:{photo:["profile","image"],heroImage:["profile","image"],resume:["documents","document"]},
  settings:{favicon:["profile","image"]}
};
async function objectPage(page){
  const data=await api("/api/"+page);
  const formData=page==="profile"?{
    ...data,
    socialLinkedin:data.social?.linkedin||"",
    socialGithub:data.social?.github||"",
    socialTwitter:data.social?.twitter||"",
    socialTelegram:data.social?.telegram||"",
    socialInstagram:data.social?.instagram||"",
    socialDev:data.social?.dev||""
  }:data;
  $("#content").innerHTML=`<form id="object-form" class="form-grid">${fields[page].map(([key,label])=>`<label>${label}${key.toLowerCase().includes("description")||key==="footerText"?`<textarea name="${key}">${escapeHtml(formData[key]||"")}</textarea>`:`<input name="${key}" value="${escapeHtml(formData[key]||"")}">`}${uploadFields[page]?.[key]?uploadPicker(key,...uploadFields[page][key],formData[key]):""}</label>`).join("")}<div class="full"><button type="submit">Simpan Perubahan</button></div></form>`;
  wireUploads($("#object-form"));
  $("#object-form").addEventListener("submit",async e=>{
    e.preventDefault();const fd=new FormData(e.target);const result={...data};
    for(const [key] of fields[page]) {
      if(page==="profile"&&key.startsWith("social")) continue;
      result[key]=fd.get(key);
    }
    if(page==="profile"){
      result.social={
        linkedin:fd.get("socialLinkedin")||"",
        github:fd.get("socialGithub")||"",
        twitter:fd.get("socialTwitter")||"",
        telegram:fd.get("socialTelegram")||"",
        instagram:fd.get("socialInstagram")||"",
        dev:fd.get("socialDev")||""
      };
    }
    try{await api("/api/"+page,{method:"PUT",body:JSON.stringify(result)});alert("Perubahan berhasil disimpan")}catch(error){alert(error.message)}
  });
}
async function collectionPage(page){
  $("#content").innerHTML='<div class="loading">Memuat...</div>';const data=await api("/api/"+page);
  const labels={skills:["name","icon"],education:["degree","institution"],projects:["name","category"],experience:["company","category"]};
  const rows=labels[page].map(x=>x);
  const headerLabels={name:"Nama",icon:"Ikon",degree:"Gelar",institution:"Institusi",category:"Kategori",company:"Perusahaan / Organisasi / Proyek"};
  const addLabels={skills:"Keahlian",education:"Pendidikan",projects:"Proyek",experience:"Pengalaman"};
  $("#content").innerHTML=`<div class="toolbar"><button id="add-item">Tambah ${addLabels[page]||"Item"}</button></div><div class="table-wrap"><table><thead><tr>${rows.map(x=>`<th>${headerLabels[x]||x}</th>`).join("")}<th>Aktif</th><th>Tindakan</th></tr></thead><tbody>${data.sort((a,b)=>(a.order||0)-(b.order||0)).map((item,i)=>`<tr><td>${escapeHtml(item[rows[0]]||"")}</td><td>${escapeHtml(item[rows[1]]||"")}</td><td>${item.enabled!==false?"Ya":"Tidak"}</td><td class="actions"><button data-edit="${i}">Edit</button><button class="danger" data-delete="${i}">Hapus</button></td></tr>`).join("")||'<tr><td colspan="4" class="empty">Belum ada data</td></tr>'}</tbody></table></div>`;
  $("#add-item").onclick=()=>editCollectionItem(page,data,null);
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editCollectionItem(page,data,data[Number(b.dataset.edit)]));
  document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(confirm("Hapus item ini?")){data.splice(Number(b.dataset.delete),1);await api("/api/"+page,{method:"PUT",body:JSON.stringify(data)});collectionPage(page)}});
}
function editCollectionItem(page,data,item){
  const value=item||{};
  const template={
    skills:`<label>Nama<input name="name" value="${escapeHtml(value.name||"")}"></label><label>URL Ikon<input name="icon" value="${escapeHtml(value.icon||"")}">${uploadPicker("icon","skills",value.icon||"")}</label>`,
    education:`<label>Gelar / Jenjang<input name="degree" value="${escapeHtml(value.degree||"")}"></label><label>Institusi<input name="institution" value="${escapeHtml(value.institution||"")}"></label><label>Tahun mulai<input name="startYear" value="${escapeHtml(value.startYear||"")}"></label><label>Tahun selesai<input name="endYear" value="${escapeHtml(value.endYear||"")}"></label><label>URL Gambar<input name="image" value="${escapeHtml(value.image||"")}">${uploadPicker("image","education",value.image||"")}</label><label>Deskripsi<textarea name="description">${escapeHtml(value.description||"")}</textarea></label>`,
    projects:`<label>Nama<input name="name" value="${escapeHtml(value.name||"")}"></label><label>Kategori<select name="category"><option value="mern" ${value.category==="mern"?"selected":""}>MERN Stack</option><option value="lamp" ${value.category==="lamp"?"selected":""}>LAMP Stack</option><option value="basicweb" ${value.category==="basicweb"?"selected":""}>Web Dasar</option><option value="android" ${value.category==="android"?"selected":""}>Aplikasi Android</option></select></label><label>URL Gambar<input name="image" value="${escapeHtml(value.image||"")}">${uploadPicker("image","projects",value.image||"")}</label><label>Deskripsi<textarea name="desc">${escapeHtml(value.desc||"")}</textarea></label><label>Tautan demo<input name="view" value="${escapeHtml(value.links?.view||"")}"></label><label>Tautan sumber<input name="code" value="${escapeHtml(value.links?.code||"")}"></label>`,
    experience:`<label>Kategori pengalaman<select name="category"><option value="work" ${value.category==="work"?"selected":""}>Pengalaman Kerja</option><option value="organization" ${value.category==="organization"?"selected":""}>Pengalaman Organisasi</option><option value="internship" ${value.category==="internship"?"selected":""}>Pengalaman Magang</option><option value="project" ${value.category==="project"?"selected":""}>Pengalaman Proyek</option></select></label><label>Perusahaan / Organisasi / Proyek<input name="company" value="${escapeHtml(value.company||"")}"></label><label>Posisi / Peran<input name="position" value="${escapeHtml(value.position||"")}"></label><label>Lokasi<input name="location" value="${escapeHtml(value.location||"")}"></label><label>Tanggal mulai<input name="startDate" type="month" value="${escapeHtml(value.startDate||"")}"></label><label>Tanggal selesai<input name="endDate" type="month" value="${escapeHtml(value.endDate||"")}"></label><label>URL Gambar<input name="image" value="${escapeHtml(value.image||"")}">${uploadPicker("image","experience",value.image||"")}</label><label class="full">Deskripsi<textarea name="description">${escapeHtml(value.description||"")}</textarea></label><label>Saat ini aktif<select name="current"><option value="true" ${value.current?"selected":""}>Ya</option><option value="false" ${!value.current?"selected":""}>Tidak</option></select></label>`
  };
  $("#content").innerHTML=`<form id="edit-form" class="form-grid">${template[page]}<label>Urutan<input name="order" type="number" value="${value.order||data.length+1}"></label><label>Aktif<select name="enabled"><option value="true" ${value.enabled!==false?"selected":""}>Ya</option><option value="false" ${value.enabled===false?"selected":""}>Tidak</option></select></label><div class="full"><button type="submit">Simpan</button> <button type="button" id="cancel">Batal</button></div></form>`;
  wireUploads($("#edit-form"));
  $("#cancel").onclick=()=>collectionPage(page);
  $("#edit-form").onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.target);const next=page==="projects"?{...value,id:value.id||`${page}-${cryptoRandom()}`,name:fd.get("name"),category:fd.get("category"),image:fd.get("image"),desc:fd.get("desc"),links:{view:fd.get("view"),code:fd.get("code")},order:Number(fd.get("order")),enabled:fd.get("enabled")==="true"}:{...value,id:value.id||`${page}-${cryptoRandom()}`,order:Number(fd.get("order")),enabled:fd.get("enabled")==="true"};
    for(const pair of fd.entries()) if(!["order","enabled","view","code"].includes(pair[0])) next[pair[0]]=pair[1];
    if(page==="experience") next.current=fd.get("current")==="true";
    if(item){const i=data.indexOf(item);data[i]=next}else data.push(next);
    try{await api("/api/"+page,{method:"PUT",body:JSON.stringify(data)});collectionPage(page)}catch(error){alert(error.message)}
  };
}
function cryptoRandom(){return (crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2))}
async function backupPage(){
  $("#content").innerHTML=`<div class="backup-card"><h2>Unduh cadangan</h2><p>Simpan salinan semua konten portofolio sebagai file JSON.</p><button id="download-backup">Unduh Cadangan</button></div><div class="backup-card"><h2>Pulihkan konten</h2><p>Pulihkan konten dari file cadangan JSON yang pernah diunduh.</p><input type="file" id="restore-file" accept=".json,application/json"><button id="restore-backup">Pulihkan</button></div>`;
  $("#download-backup").onclick=()=>{window.open("/api/backups","_blank")};
  $("#restore-backup").onclick=async()=>{const file=$("#restore-file").files[0];if(!file)return alert("Pilih file cadangan");const fd=new FormData();fd.append("file",file);try{await api("/api/backups/restore",{method:"POST",body:fd});alert("Cadangan berhasil dipulihkan")}catch(error){alert(error.message)}};
}
session();
