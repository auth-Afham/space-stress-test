// Formulas and limits for each kind of challenge. Keep in step with solvers/.
export const DOCS = {
  beam: {
    formulas: `I = b h³ / 12
deflection = F L³ / (3 E I)
stress = 6 F L / (b h²)
f1 = (1.8751² / 2πL²) √(E I_min / ρA)
margin = yield / (stress × SF) − 1`,
    limits:
      "Linear elastic, static tip force, perfectly fixed end. Self-weight, payload mass in the frequency, shear deformation, buckling (including lateral-torsional buckling of tall thin beams), fatigue, joints and stress concentrations are ignored. Inputs outside the slender-beam, small-deflection range are refused.",
    view: "Static shape at true scale. Colour shows bending stress along the length: red highest, blue lowest.",
    code: "Define a variable named beam. Materials: aluminium_6061_t6 or aluminium_7075_t6.",
  },
  rover: {
    formulas: `CG height h = clearance + CG height above floor
tip angle = atan((track / 2) / h)
margin = (track / 2h) / (SF × tan(slope)) − 1`,
    limits:
      "Static, rigid rover on a rigid slope, tipping sideways only, centre of gravity midway between the wheels. Suspension, soft soil, sliding, bumps, speed and obstacles are ignored.",
    view: "Drawn on the challenge slope. The yellow line is the weight acting down from the centre of gravity: outside the downhill wheel means tipping. Body shape is illustrative.",
    code: "Define a variable named rover.",
  },
};
