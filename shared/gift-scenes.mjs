// Deterministic original local scene state. No randomness, purchases or network calls.
export const sceneSpecs={
 star:{steps:5,parcel:'foil',tone:'sine',pace:.19,release:.45,finish:'Five golden points glow'},
 flake:{steps:6,parcel:'crystal',tone:'sine',pace:.13,release:.65,finish:'A complete six-point crystal'},
 candy:{steps:3,parcel:'jar',tone:'triangle',pace:.12,release:.26,finish:'Three peppermint swirls'},
 house:{steps:3,parcel:'cottage',tone:'triangle',pace:.23,release:.5,finish:'The cottage door is open'},
 bear:{steps:2,parcel:'fabric',tone:'sine',pace:.23,release:.4,finish:'A warm little hug'},
 globe:{steps:1,parcel:'dome',tone:'sine',pace:.18,release:.65,finish:'Snow drifts around the tiny forest'},
 train:{steps:3,parcel:'ticket',tone:'triangle',pace:.16,release:.24,finish:'The train has arrived'},
 deer:{steps:4,parcel:'lantern',tone:'sine',pace:.21,release:.4,finish:'The reindeer has found its way'},
 aurora:{steps:100,parcel:'silk',tone:'sine',pace:.34,release:1.0,finish:'Your own northern lights'},
 castle:{steps:3,parcel:'gate',tone:'triangle',pace:.23,release:.65,finish:'The palace gates are open'},
 crown:{steps:3,parcel:'velvet',tone:'sine',pace:.24,release:.6,finish:'A royal celebration'},
 miracle:{steps:2,parcel:'book',tone:'triangle',pace:.28,release:.7,finish:'A Christmas miracle'}
};
export function advanceScene(art,step){const n=sceneSpecs[art]?.steps||1;return Math.min(n,Math.max(0,Number.isFinite(step)?Math.floor(step):0)+1)}
export const sceneProgress=(art,step)=>Math.max(0,Math.min(1,step/(sceneSpecs[art]?.steps||1)));
