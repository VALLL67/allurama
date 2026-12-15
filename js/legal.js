// Page des mentions légales : si on vient du site, « Retour » revient à l'endroit exact
// où on était (sans tout recharger) ; sinon il ouvre la page d'accueil.
{
  const fromSite = document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1;
  for (const a of document.querySelectorAll('a[href="./"]')) {
    a.addEventListener('click', e => {
      if (!fromSite) return;
      e.preventDefault();
      history.back();
    });
  }
}
