// Sorting BodyParts3D's parts: which layer of the explorer each is drawn in, which body system it belongs to, which
// kind of tissue it is (for its material), and which side. Worked out from the part's English (FMA) name and the names of
// the concepts it is a kind of (its IS-A ancestors), so no part needs to be listed by hand.

const has = (s, ...words) => words.some((w) => s.includes(w));
const re = (s, r) => r.test(s);

// returns { layer, system, tissue, side } or null to leave the part out
export function classify(name, ancestors) {
  const n = name.toLowerCase(), a = ancestors.map((x) => x.toLowerCase()), A = a.join('|');
  const side = /\bleft\b/.test(n) ? 'left' : /\bright\b/.test(n) ? 'right' : 'mid';
  const R = (layer, system, tissue) => ({ layer, system, tissue, side });

  if (n === 'skin') return R('skin', 'integumentary', 'skin');

  // the liver's segments ("hepatovenous" segments are pieces of liver, not veins) and its bile ducts
  if (has(n, 'biliary tree', 'duct of caudate lobe', 'hepatic duct', 'bile duct', 'cystic duct')) return R('organs', 'digestive', 'bile');
  if (has(n, 'hepatovenous segment', 'lobe of liver', 'sector of right liver', 'sector of left liver', 'liver')) return R('organs', 'digestive', 'liver');
  // anything named as an artery or a vein is one (the heart's own veins, the arteries of the lung)
  if (re(n, /\b(artery|arteries|arterial arch|aorta)\b/) && !has(n, 'ligament')) return R('arteries', 'cardiovascular', 'artery');
  if (re(n, /\b(vein|veins|venous arch|vena cava|venous plexus)\b/)) return R('veins', 'cardiovascular', /portal|splenic vein|mesenteric vein/.test(n) ? 'portal' : 'vein');
  // the blood inside the heart's chambers
  if (re(n, /^cavity of (left|right) (ventricle|atrium)/)) return R('organs', 'cardiovascular', 'blood');

  // the heart first (its "papillary muscles" and "ventricles" are not skeletal muscle or brain)
  if (has(n, 'atrium', 'atrial', 'papillary muscle', 'chorda', 'leaflet', 'cusp of', 'valve', 'myocardium', 'endocardium', 'pericardi', 'trabecula carnea', 'interventricular', 'interatrial', 'crista terminalis', 'conus arteriosus', 'auricle of left', 'auricle of right', 'moderator band', 'septomarginal')
    || re(n, /\b(left|right) ventricle\b/) || has(n, 'wall of ventricle', 'cavity of ventricle', 'cavity of left ventricle', 'cavity of right ventricle', 'heart') || has(A, 'region of papillary muscle', 'cardiac valve', 'wall of heart', 'cardiac chamber'))
    return R('organs', 'cardiovascular', 'heart');

  // nerves (the brain's own parts are handled below)
  if (has(A, '|nerve|', 'segment of neural tree', 'nerve trunk') || a.includes('nerve') || re(n, /\bnerve\b|\bnerves\b|ganglion|chiasm|nervus|plexus of nerve/)) {
    if (!has(n, 'artery', 'vein', 'venous', 'arterial')) return R('nerves', 'nervous', 'nerve');
  }

  // the brain and the spinal cord
  if (has(n, 'cerebr', 'gyrus', 'lobule', 'thalam', 'colliculus', 'midbrain', 'pons', 'medulla oblongata', 'cerebell', 'white matter', 'choroid plexus', 'septum of telencephalon', 'stria terminalis', 'stria medullaris', 'mammillary', 'tuber cinereum', 'lamina terminalis', 'insula', 'corpus callosum', 'fornix', 'hippocamp', 'amygdal', 'caudate', 'putamen', 'pallidus', 'globus', 'brain', 'third ventricle', 'fourth ventricle', 'lateral ventricle', 'cerebral aqueduct', 'pineal', 'neuraxis', 'diencephalon', 'telencephalon', 'metencephalon', 'hindbrain', 'subarachnoid', 'spinal cord', 'cuneus', 'precuneus', 'operculum', 'temporal pole', 'frontal pole', 'occipital pole', 'uncus', 'peduncle', 'tegmentum', 'claustrum', 'internal capsule', 'external capsule', 'olfactory bulb', 'olfactory tract', 'hypothalam')
    || has(A, 'segment of brain', 'zone of neuraxis', 'region of ventricular system', 'segment of neuraxis', 'gray matter', 'white matter', 'cerebral hemisphere'))
    if (!has(n, 'artery', 'vein', 'sinus', 'venous', 'arterial')) return R('organs', 'nervous', 'brain');

  // blood vessels
  if (a.includes('artery') || has(A, 'segment of systemic artery', 'arterial trunk', 'arterial anastomosis', 'set of arteries', 'zone of artery', 'segment of artery', 'arterial tree', 'segment of aorta') || re(n, /arter|aorta|aortic arch|trunk of .*artery|coronary/))
    return R('arteries', 'cardiovascular', 'artery');
  if (a.includes('vein') || has(A, 'venous trunk', 'venous anastomosis', 'set of veins', 'tributary of', 'venous tree', 'segment of systemic vein', 'trunk of systemic vein') || re(n, /\bvein|vena cava|venous|\bsinus\b.*(dural|sagittal|transverse|sigmoid|cavernous|petrosal|straight)|sagittal sinus|transverse sinus|sigmoid sinus|cavernous sinus|straight sinus|petrosal sinus|occipital sinus|confluence of sinuses/)) {
    return R('veins', 'cardiovascular', /portal|splenic vein|mesenteric vein/.test(n) ? 'portal' : 'vein');
  }

  // the eye and its glands, the ear
  if (has(n, 'eyeball', 'lens', 'vitreous', 'retina', 'choroid', 'sclera', 'cornea', 'iris', 'ciliary body', 'chamber of eyeball', 'tarsal plate', 'lacrimal gland', 'conjunctiva', 'eyelid', 'trochlea of', 'suspensory ligament of', 'fibrous layer of eyeball', 'vascular layer of eyeball', 'cochlea', 'vestibule of ear', 'ossicle', 'malleus', 'incus', 'stapes', 'tympanic membrane', 'semicircular')
    || has(A, 'eyeball', 'layer of wall of eyeball', 'region of vascular layer of eyeball'))
    return R('organs', 'senses', has(n, 'tarsal plate', 'trochlea', 'suspensory', 'lacrimal') ? 'ligament' : 'eye');

  // teeth and bone and cartilage
  if (a.includes('tooth') || has(n, 'tooth', 'incisor', 'canine', 'premolar', 'molar tooth', 'molar')) return R('skeleton', 'skeletal', 'tooth');
  if (has(n, 'gingiva')) return R('organs', 'digestive', 'mucosa');
  const larynx = has(n, 'thyroid cartilage', 'cricoid', 'arytenoid', 'epiglott', 'corniculate', 'cuneiform cartilage', 'tracheal cartilage', 'vocal', 'larynx', 'laryngeal', 'thyrohyoid', 'cricothyroid ligament', 'conus elasticus', 'quadrangular membrane', 'thyro-epiglottic', 'hyo-epiglottic', 'aryepiglottic');
  if (larynx && !has(n, 'muscle', 'artery', 'vein', 'nerve') && !a.includes('muscle organ')) return R('organs', 'respiratory', has(n, 'ligament', 'membrane') ? 'ligament' : 'cartilage');
  if (a.includes('bone organ') || has(A, 'bone organ', 'segment of bone', 'zone of bone') || has(n, 'xiphoid', 'vertebra', 'sacrum', 'coccyx', 'sternum', 'manubrium')) return R('skeleton', 'skeletal', 'bone');
  if (a.includes('cartilage organ') || has(n, 'costal cartilage', 'meniscus', 'articular disc', 'intervertebral disc', 'cartilage', 'symphysis')) return R('skeleton', 'skeletal', 'cartilage');

  // tendons, ligaments and sheets of fibrous tissue
  if (has(n, 'tendon', 'aponeurosis', 'tendinous arch')) return R('muscles', 'muscular', 'tendon');
  if (has(n, 'ligament', 'interosseous membrane', 'membrane', 'retinaculum', 'fascia', 'capsule of', 'joint capsule', 'labrum', 'plantar aponeurosis', 'tarsal plate')) return R('skeleton', 'skeletal', 'ligament');

  // skeletal muscle (and the parts and heads of muscles)
  if (a.includes('muscle organ') || has(A, 'zone of muscle organ', 'musculature', 'muscle organ') || re(n, /\b(muscle|head of|belly of|part of .*(deltoid|trapezius|pectoralis|cricothyroid|longus colli))\b/) || has(n, 'interossei', 'lumbricals', 'levatores costarum', 'intertransversarii', 'interspinales', 'rotatores', 'multifidus', 'puborectalis', 'pubococcygeus', 'iliococcygeus', 'levator ani', 'diaphragm', 'platysma', 'sphincter'))
    if (!has(n, 'taenia', 'muscle layer', 'muscular layer')) return R('muscles', 'muscular', 'muscle');

  // the organs
  if (has(n, 'pharyngeal raphe')) return R('organs', 'digestive', 'mucosa');
  if (has(n, 'trachea', 'bronch', 'lung', 'pleura', 'nasal', 'pharyn', 'lingular', 'segmental bronchial', 'lobar bronch', 'nose', 'naris', 'concha', 'paranasal', 'maxillary sinus', 'frontal sinus', 'sphenoidal sinus', 'ethmoidal')) return R('organs', 'respiratory', has(n, 'bronch', 'trachea', 'lingular') ? 'airway' : 'lung');
  if (has(n, 'esophag', 'oesophag', 'stomach', 'gastric', 'pylor', 'cardia', 'duoden', 'jejun', 'ileum', 'ileal', 'caecum', 'cecum', 'colon', 'appendix', 'rectum', 'anal canal', 'anus', 'liver', 'hepat', 'biliary', 'bile', 'gallbladder', 'cystic duct', 'pancrea', 'tongue', 'lingual', 'mouth', 'oral', 'palate', 'uvula', 'tonsil', 'parotid', 'submandibular gland', 'sublingual gland', 'salivary', 'mesocolon', 'mesentery', 'omentum', 'peritone', 'taenia', 'small intestine', 'large intestine', 'flexure'))
    return R('organs', 'digestive', has(n, 'liver', 'hepat', 'biliary') ? 'liver' : has(n, 'pancrea') ? 'pancreas' : has(n, 'gallbladder', 'bile', 'cystic duct') ? 'bile' : has(n, 'parotid', 'submandibular', 'sublingual', 'salivary') ? 'gland' : has(n, 'mesocolon', 'mesentery', 'omentum', 'peritone') ? 'peritoneum' : 'gut');
  if (has(n, 'kidney', 'renal', 'ureter', 'urinary bladder', 'urethra', 'trigone')) return R('organs', 'urinary', has(n, 'kidney', 'renal') ? 'kidney' : 'urinary');
  if (has(n, 'testis', 'epididym', 'seminal vesicle', 'prostate', 'penis', 'scrot', 'ductus deferens', 'vas deferens', 'spermatic', 'ejaculatory', 'glans', 'corpus spongiosum', 'corpus cavernosum', 'bulbourethral'))
    return R('organs', 'reproductive', has(n, 'penis', 'glans', 'scrot', 'corpus spongiosum', 'corpus cavernosum') ? 'genital' : 'repro');
  if (has(n, 'adrenal', 'suprarenal', 'pituitary', 'hypophysis', 'thyroid gland', 'parathyroid')) return R('organs', 'endocrine', 'gland');
  if (has(n, 'spleen', 'splenic', 'thymus', 'lymph')) return R('organs', 'immune', has(n, 'spleen', 'splenic') ? 'spleen' : 'lymph');
  return null;
}

// the colour a tissue is drawn in (the materials add sheen, fibres and so on); poster conventions for vessels and nerves
export const TISSUE_COLOR = {
  skin: '#d9a184', muscle: '#a8322e', tendon: '#d8d2c4', bone: '#e6dcc4', cartilage: '#b9d3d6', ligament: '#d6d0c2', tooth: '#f2ecdc',
  artery: '#c8202a', vein: '#2d4fa8', portal: '#6a3d9a', nerve: '#f2c94c', brain: '#d9a59a', heart: '#a3302c', eye: '#e8e4de',
  airway: '#d9a3a0', lung: '#d98c8c', gut: '#d98a7a', mucosa: '#d9818a', liver: '#7a2a22', pancreas: '#d9b27a', bile: '#5f8f3a', gland: '#c99a6e', peritoneum: '#e8c9a0',
  kidney: '#8a2a2a', urinary: '#d9a07a', repro: '#c9867a', genital: '#c98a7c', spleen: '#6a2a4a', lymph: '#7fbf6a', blood: '#5a0a10',
};
