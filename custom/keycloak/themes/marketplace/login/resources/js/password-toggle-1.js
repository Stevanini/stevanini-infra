// "olhinho" em todo campo de senha (login, cadastro, redefinição): alterna type password/text
document.addEventListener("DOMContentLoaded",function(){
  var on='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var off='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a17.7 17.7 0 0 1 4.1-5M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a17.8 17.8 0 0 1-2.2 3.2M1 1l22 22M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  document.querySelectorAll("input[type=password]").forEach(function(i){
    var w=document.createElement("div"),b=document.createElement("button");
    w.className="pw-wrap";i.parentNode.insertBefore(w,i);w.appendChild(i);
    b.type="button";b.className="pw-toggle";b.innerHTML=on;b.setAttribute("aria-label","Mostrar senha");
    b.addEventListener("click",function(){
      var show=i.type==="password";i.type=show?"text":"password";
      b.innerHTML=show?off:on;b.setAttribute("aria-label",show?"Ocultar senha":"Mostrar senha");
    });
    w.appendChild(b);
  });
});
