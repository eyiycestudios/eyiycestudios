(() => {
  'use strict';
  const {hash,pathname,search}=location;
  if (!['/','/index.html'].includes(pathname) || !/^#(?:invite_token|recovery_token)=/.test(hash)) return;
  const match=/^#(invite_token|recovery_token)=([A-Za-z0-9_.-]{8,4096})$/.exec(hash);
  history.replaceState(null,'',pathname+search);
  if (match) location.replace('/admin/#'+match[1]+'='+match[2]);
})();