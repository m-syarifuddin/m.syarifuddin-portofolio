$(document).ready(function(){

    $('#menu').click(function(){
        $(this).toggleClass('fa-times');
        $('.navbar').toggleClass('nav-toggle');
    });

    $(window).on('scroll load',function(){
        $('#menu').removeClass('fa-times');
        $('.navbar').removeClass('nav-toggle');

        if(window.scrollY>60){
            document.querySelector('#scroll-top').classList.add('active');
        }else{
            document.querySelector('#scroll-top').classList.remove('active');
        }
    });
});

/* ===== SCROLL REVEAL ANIMATION ===== */
const srtop = ScrollReveal({
    origin: 'top',
    distance: '80px',
    duration: 1000,
    reset: true
});

/* SCROLL EXPERIENCE */
srtop.reveal('.experience .timeline',{delay: 400});
srtop.reveal('.experience .timeline .container',{interval: 400}); 


// Start of Tawk.to Live Chat
var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
(function(){
var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
s1.async=true;
s1.src='https://embed.tawk.to/60df10bf7f4b000ac03ab6a8/1f9jlirg6';
s1.charset='UTF-8';
s1.setAttribute('crossorigin','*');
s0.parentNode.insertBefore(s1,s0);
})();
// End of Tawk.to Live Chat


// disable developer mode
document.onkeydown = function(e) {
  if(e.keyCode == 123) {
     return false;
  }
  if(e.ctrlKey && e.shiftKey && e.keyCode == 'I'.charCodeAt(0)) {
     return false;
  }
  if(e.ctrlKey && e.shiftKey && e.keyCode == 'C'.charCodeAt(0)) {
     return false;
  }
  if(e.ctrlKey && e.shiftKey && e.keyCode == 'J'.charCodeAt(0)) {
     return false;
  }
  if(e.ctrlKey && e.keyCode == 'U'.charCodeAt(0)) {
     return false;
  }
}

document.addEventListener('visibilitychange',
function(){
    if(document.visibilityState === "visible"){
        document.title = "Experience | Portfolio M. Syarifuddin";
        $("#favicon").attr("href","/assets/images/favicon.png");
    }
    else {
        document.title = "Come Back To Portfolio";
        $("#favicon").attr("href","/assets/images/favhand.png");
    }
});

async function loadExperience() {
  try {
    const response = await fetch("/api/experience");
    if (!response.ok) throw new Error("API unavailable");
    const items = await response.json();
    const timeline = document.querySelector(".experience .timeline");
    if (!timeline) return;
    timeline.innerHTML = renderExperienceGallery(items);
  } catch (error) {
    console.warn("Experience API unavailable; using static content.", error);
  }
}
function escapeExperienceHtml(value){return String(value||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function formatExperienceDate(value){if(!value)return "";const [year,month]=value.split("-");if(!month)return year;return new Date(`${value}-01T00:00:00`).toLocaleDateString("en-US",{month:"short",year:"numeric"})}
function renderExperienceGallery(items) {
  const categories = [
    ["work","Work Experience","fas fa-briefcase"],
    ["organization","Organizational Experience","fas fa-users"],
    ["internship","Internship Experience","fas fa-user-graduate"],
    ["project","Project Experience","fas fa-code"]
  ];
  return `<div class="experience-gallery">${categories.map(([category,title,icon])=>{
    const entries=items.filter(x=>x.enabled!==false&&(x.category||"work")===category).sort((a,b)=>(a.order||0)-(b.order||0));
    if(!entries.length)return "";
    return `<section class="experience-group"><div class="experience-group-heading"><h3><i class="${icon}"></i> ${title}</h3><span>${entries.length} ${entries.length===1?"item":"items"}</span></div><div class="experience-grid">${entries.map(x=>`
      <article class="experience-card"><div class="experience-image">${x.image?`<button type="button" class="experience-image-button" data-experience-lightbox data-image="${escapeExperienceHtml(x.image)}" data-title="${escapeExperienceHtml(x.company)}" data-description="${escapeExperienceHtml(x.description)}" aria-label="Perbesar foto ${escapeExperienceHtml(x.company)}"><img src="${escapeExperienceHtml(x.image)}" alt="${escapeExperienceHtml(x.company)}"></button>`:`<span><i class="${icon}"></i></span>`}</div>
      <div class="experience-card-body"><span class="experience-category">${escapeExperienceHtml(title)}</span><h4>${escapeExperienceHtml(x.company)}</h4><h5>${escapeExperienceHtml(x.position)}</h5><p>${escapeExperienceHtml(formatExperienceDate(x.startDate))}${x.startDate?" - ":""}${x.current?"Present":escapeExperienceHtml(formatExperienceDate(x.endDate))}</p>${x.location?`<p class="experience-location"><i class="fas fa-map-marker-alt"></i> ${escapeExperienceHtml(x.location)}</p>`:""}${x.description?`<p class="experience-description">${escapeExperienceHtml(x.description)}</p>`:""}</div></article>`).join("")}</div></section>`;
  }).join("")}</div>`;
}
loadExperience();