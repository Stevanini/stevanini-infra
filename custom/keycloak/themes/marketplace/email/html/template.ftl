<#macro emailLayout>
<!doctype html>
<#-- Claro e simples: o modo escuro de alguns leitores (Outlook) recolore o e-mail e não há como impedir; só as imagens ficam intactas. -->
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="color-scheme" content="only light"><meta name="supported-color-schemes" content="only light"></head>
<body bgcolor="#E6E7E8" style="margin:0;padding:0;background:#E6E7E8;font-family:Arial,Helvetica,sans-serif;color:#1F2428">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#E6E7E8" style="background:#E6E7E8"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="440" cellpadding="0" cellspacing="0" bgcolor="#F7F7F6" style="width:100%;max-width:440px;background:#F7F7F6;border:1px solid #C6C9CC;border-radius:24px">
<#-- shortcut: "59oe0" é a versão de recursos do Keycloak e muda ao atualizá-lo; com o frontend-web publicado, hospedar a imagem lá. -->
<tr><td align="center" style="padding:32px 32px 0"><img src="https://gateway.stevanini.com.br/auth/resources/59oe0/login/marketplace/img/logo-email.png" width="96" height="96" alt="Marketplace" style="display:block;border:0"></td></tr>
<tr><td style="padding:24px 32px 32px;font-size:15px;line-height:1.6;text-align:center;color:#1F2428"><#nested></td></tr>
</table>
<p style="font-size:12px;color:#4E565C;margin:16px 0 0">Mensagem automática, não responda este e-mail.</p>
</td></tr></table></body></html>
</#macro>
