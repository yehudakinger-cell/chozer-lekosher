// Runs before everything else. Since 3.41 the app runs from a copy in the phone's app storage (so it can update
// itself), and the stored data has to come along from the old address once.
(function () {
  var A = window.Android;
  if (!A || !A.handOverStorage) return;
  if (/[?&]move=1/.test(location.search)) {
    // the old address: give everything stored here to the shell, which then opens the new address
    var all = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); all[k] = localStorage.getItem(k); }
    window.__moving = true;
    A.handOverStorage(JSON.stringify(all));
    // swallow the rest of this page, so the app itself never starts here
    document.write("<plaintext style=\"display:none\">");
    if (window.stop) window.stop();
    return;
  }
  var s = A.takeHandedOver && A.takeHandedOver();
  if (!s) return;
  try {
    var data = JSON.parse(s), keys = Object.keys(data);
    if (localStorage.length === 0 && keys.length) {
      // all or nothing, so a half copy never looks like the real data
      try { keys.forEach(function (k) { localStorage.setItem(k, data[k]); }); }
      catch (e) { localStorage.clear(); return; }
    }
    A.dropHandedOver();
  } catch (e) { }
})();
