// Which parts of the real body each atlas entry is: a pattern over the parts' anatomical (FMA) names. An entry not
// listed here is matched by its own name (either side), so "Sartorius" finds "Right sartorius" and "Left sartorius".
export const BODYMAP = {
  // respiratory
  'nasal-cavity': /nasal (cavity|septum)|concha/i, pharynx: /^(subdivision of )?pharynx|pharyngeal (constrictor|raphe)|nasopharynx|oropharynx|laryngopharynx/i,
  larynx: /thyroid cartilage|cricoid|arytenoid|epiglott|corniculate|cuneiform cartilage|vocal|thyrohyoid membrane|cricothyroid/i, epiglottis: /epiglott/i, 'vocal-cords': /vocal (ligament|fold)/i,
  trachea: /^trachea$/i, 'tracheal-cartilage': /tracheal cartilage/i, 'right-main-bronchus': /right main bronchus/i, 'left-main-bronchus': /left main bronchus/i,
  'segmental-bronchus': /segmental bronchial tree|lingular bronchial tree/i, bronchus: /bronchus|bronchial tree/i,
  lungs: /segment of (left|right) lung/i, pleura: /pleura/i, diaphragm: /^diaphragm$/i,
  // heart and vessels
  heart: /^wall of (ventricle|left atrium|right atrium)$|papillary muscle|valve|leaflet|cusp of/i, pericardium: /pericardi/i,
  'right-atrium': /(wall|cavity) of right atrium/i, 'left-atrium': /(wall|cavity) of left atrium/i, 'right-ventricle': /cavity of right ventricle|of right ventricle$/i, 'left-ventricle': /cavity of left ventricle|of left ventricle$/i,
  'mitral-valve': /mitral|left atrioventricular valve/i, 'tricuspid-valve': /tricuspid|right atrioventricular valve/i, 'aortic-valve': /aortic valve|cusp of aortic/i, 'pulmonary-valve': /pulmonary valve|cusp of pulmonary/i,
  'papillary-muscle': /papillary muscle/i, 'left-coronary-artery': /left coronary artery|anterior interventricular (branch|artery)|circumflex branch/i, 'right-coronary-artery': /right coronary artery|posterior interventricular/i,
  aorta: /^(ascending |descending |thoracic |abdominal )?aorta$|arch of aorta|aortic arch|segment of (thoracic )?aorta/i, 'common-carotid-artery': /common carotid artery/i, 'pulmonary-veins': /pulmonary vein/i, 'pulmonary-trunk': /pulmonary trunk/i, 'vena-cava': /vena cava/i,
  'internal-carotid-artery': /internal carotid artery/i, 'middle-cerebral-artery': /middle cerebral artery/i, 'basilar-artery': /basilar artery/i,
  'circle-of-willis': /(anterior|posterior) communicating artery|(anterior|posterior) cerebral artery$|^(left |right )?(anterior|posterior) cerebral artery/i,
  // nervous
  brain: /cerebr|gyrus|lobule|thalam|cerebell|white matter|corpus callosum|midbrain|pons|medulla oblongata|caudate|putamen|globus|insula|hippocamp|amygdal/i,
  cerebrum: /cerebral hemisphere|gyrus|lobule|white matter of|insula|corpus callosum/i, 'frontal-lobe': /frontal (gyrus|lobe|pole)|precentral|orbital gyr|gyrus rectus|straight gyrus/i,
  'parietal-lobe': /parietal|postcentral|supramarginal|angular gyrus|precuneus/i, 'temporal-lobe': /temporal (gyrus|lobe|pole)|fusiform|parahippocampal|transverse temporal/i, 'occipital-lobe': /occipital (gyrus|lobe|pole)|cuneus|lingual gyrus|calcarine/i,
  'precentral-gyrus': /precentral gyrus/i, 'postcentral-gyrus': /postcentral gyrus/i, 'corpus-callosum': /corpus callosum/i, cerebellum: /cerebell/i, brainstem: /midbrain|pons|medulla oblongata|peduncle of midbrain|tegmentum/i,
  'cerebrospinal-fluid': /(lateral|third|fourth) ventricle|cerebral aqueduct/i, meninges: /dura mater/i,
  // digestive
  mouth: /^tongue$|palate|gingiva|subdivision of mouth/i, teeth: /incisor|canine tooth|premolar|molar/i, tongue: /^tongue$|genioglossus|hyoglossus|styloglossus/i, 'salivary-glands': /parotid gland|submandibular gland|sublingual gland/i,
  oesophagus: /esophag/i, stomach: /^stomach$/i, 'small-intestine': /jejun|ileum|duoden/i, 'large-intestine': /colon|caecum|cecum|rectum|sigmoid|taenia/i, appendix: /appendix/i, 'rectum-and-anus': /rectum|anal canal|anus|anal sphincter/i,
  liver: /hepatovenous segment|lobe of liver/i, gallbladder: /gallbladder|cystic duct/i, pancreas: /^pancreas|head of pancreas|body of pancreas|tail of pancreas/i, peritoneum: /mesocolon|omentum|mesentery|peritone/i,
  // urinary
  kidney: /^(left|right) kidney$/i, ureter: /ureter$/i, bladder: /urinary bladder/i, urethra: /urethra/i,
  // skeleton
  skull: /frontal bone|parietal bone|occipital bone|temporal bone|sphenoid|ethmoid|maxilla|mandible|zygomatic bone|nasal bone|lacrimal bone|palatine bone|vomer|nasal concha/i,
  'vertebral-column': /vertebra|^atlas$|^axis$|sacrum|coccyx/i, 'intervertebral-disc': /intervertebral dis/i, 'rib-cage': /\brib$|costal cartilage|sternum|manubrium|xiphoid/i,
  'shoulder-girdle': /clavicle|scapula/i, 'arm-bones': /humerus|^(left |right )?radius$|^(left |right )?ulna$/i,
  'hand-bones': /scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate|metacarp|phalanx of .*(finger|thumb)|(proximal|middle|distal) phalanx of (index|middle|ring|little) finger/i,
  pelvis: /hip bone|ilium|ischium|pubis|sacrum|coccyx/i, femur: /femur/i, patella: /patella/i, 'leg-bones': /tibia$|fibula$/i,
  'foot-bones': /talus|calcaneus|navicular bone|cuboid|cuneiform bone|metatars|phalanx of .*(toe)|great toe/i,
  cartilage: /costal cartilage|articular cartilage|meniscus/i, ligament: /ligament/i,
  // muscles
  'skeletal-muscle': /pectoralis major|biceps brachii|rectus femoris|deltoid/i, tendon: /tendon|aponeurosis/i, deltoid: /deltoid/i, biceps: /biceps brachii/i, triceps: /triceps brachii/i, 'pectoralis-major': /pectoralis major/i,
  'abdominal-muscles': /rectus abdominis|external oblique|internal oblique|transversus abdominis|pyramidalis/i, 'gluteus-maximus': /gluteus maximus/i, quadriceps: /rectus femoris|vastus (lateralis|medialis|intermedius)/i,
  hamstrings: /biceps femoris|semitendinosus|semimembranosus/i, 'calf-muscles': /gastrocnemius|soleus|plantaris/i,
  // skin, glands, immune, senses
  skin: /^skin$/i, pituitary: /pituitary/i, thyroid: /^thyroid gland$/i, parathyroid: /parathyroid/i, 'adrenal-gland': /adrenal|suprarenal gland/i, hypothalamus: /hypothalam/i, pineal: /pineal/i,
  spleen: /^spleen$/i, tonsils: /tonsil/i, eye: /eyeball|vitreous|\blens\b|retina|choroid|sclera|cornea|\biris\b/i, cornea: /cornea/i, 'iris-and-pupil': /\biris\b/i, lens: /\blens\b/i, retina: /retina/i,
  'optic-nerve': /optic nerve|optic chiasm|optic tract/i, ear: /external ear|external acoustic meatus|tympanic membrane|cochlea/i,
  'eardrum-and-ossicles': /tympanic membrane|malleus|incus|stapes/i, cochlea: /cochlea/i, 'semicircular-canals': /semicircular canal|vestibule$/i,
  'lymph-node': /lymph node/i, 'lymph-vessel': /thoracic duct|cisterna chyli/i,
  testis: /testis/i, epididymis: /epididym/i, 'vas-deferens': /deferent duct|ductus deferens/i, prostate: /prostate/i, 'seminal-vesicle': /seminal vesicle/i,
  ovary: /ovary/i, 'uterine-tube': /uterine tube|fallopian|infundibulum of uterine|ampulla of uterine|isthmus of (fallopian|uterine)|fimbria/i, uterus: /uterus|uterine (wall|cavity)|fundus of uterus|cornua/i, cervix: /cervix|cervical os/i, vagina: /vagina/i, breast: /mammary|breast|lactiferous|areola|nipple/i,
  'spinal-cord': /spinal cord$/i, 'cauda-equina': /cauda equina/i, 'spinal-nerve': /^spinal nerve/i,
};

const clean = (s) => s.toLowerCase().replace(/\((left|right)\)/g, '').replace(/^(left|right) /, '').replace(/ of (the )?(left|right)( side)?$/, '').replace(/\s+/g, ' ').trim();

// the body's parts an atlas entry stands for
export function bodyPartsFor(entry, body) {
  if (!entry || !body) return [];
  const re = BODYMAP[entry.id];
  if (re) { const f = body.parts.filter((p) => re.test(p.name)); if (f.length) return f; }
  const names = [entry.name, ...(entry.aka ? entry.aka.split(/[,;]/) : [])].map((n) => clean(n.replace(/\s*\(.*\)$/, ''))).filter(Boolean);
  const out = body.parts.filter((p) => { const n = clean(p.name); return names.some((x) => n === x || n === x.replace(/s$/, '') || n.endsWith(' of ' + x) || n.startsWith(x + ' muscle')); });
  return out;
}
// the atlas entry a body part belongs to (the most particular one), or null
export function entryForBodyPart(part, PARTS) {
  const n = clean(part.name);
  for (const [id, e] of PARTS) { if (clean(e.name) === n || (e.aka && e.aka.split(/[,;]/).some((a) => clean(a) === n))) return id; }
  let best = null, bestLen = 1e9;
  for (const [id, re] of Object.entries(BODYMAP)) if (PARTS.has(id) && re.test(part.name)) { const len = re.source.length; if (len < bestLen) { best = id; bestLen = len; } }
  return best;
}
