"""Conservative chapter tagging for card-backed PYQ questions.

Inputs
  data/card-text/<paper>.json   (text recovered from the ExamGOAL PDFs)
  data/syllabus.csv             (canonical chapters)
Output
  data/chapter-tags.json        { "key": {unit_number, subject, chapter, confidence, hits} }

Only high-confidence matches are emitted. Anything ambiguous stays untagged —
a wrong chapter tag is worse than a missing one.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEXT_DIR = ROOT / "data" / "card-text"
SYLLABUS = ROOT / "data" / "syllabus.csv"
OUT = ROOT / "data" / "chapter-tags.json"

# chapter number -> distinctive terms. A hit is a whole-word/phrase match.
# "unique" terms alone are enough for a tag; other terms need at least 2 hits.
RULES: dict[str, dict[int, dict]] = {
    "Physics": {
        1: {"unique": ["vernier", "screw gauge", "least count", "significant figures", "dimensional analysis"], "terms": ["measurement", "error", "precision"]},
        2: {"unique": ["projectile", "relative velocity", "uniform circular motion", "retardation", "circular path"], "terms": ["displacement", "acceleration", "average speed", "average velocity", "motion", "velocity", "trajectory"]},
        3: {"unique": ["coefficient of friction", "impulse", "inclined plane", "normal reaction", "newton"], "terms": ["friction", "momentum", "pulley", "force", "contact"]},
        4: {"unique": ["work-energy", "mechanical energy", "spring constant", "conservative force", "power delivered", "elastic collision", "inelastic collision", "perfectly elastic", "perfectly inelastic"], "terms": ["work done", "kinetic energy", "potential energy", "power", "energy", "collision"]},
        5: {"unique": ["moment of inertia", "angular momentum", "radius of gyration", "centre of mass", "gyroscope", "torque"], "terms": ["angular velocity", "rotational", "rolling", "disc", "ring"]},
        6: {"unique": ["escape velocity", "orbital velocity", "kepler", "gravitational potential", "acceleration due to gravity"], "terms": ["gravitation", "satellite", "planet", "orbit", "gravity"]},
        7: {"unique": ["surface tension", "viscosity", "young's modulus", "bulk modulus", "capillary", "poiseuille"], "terms": ["stress", "strain", "fluid", "pressure", "elastic"]},
        8: {"unique": ["carnot", "heat engine", "adiabatic", "isothermal", "specific heat", "latent heat", "entropy"], "terms": ["thermodynamic", "temperature", "heat", "internal energy"]},
        9: {"unique": ["rms speed", "mean free path", "degrees of freedom", "boltzmann", "ideal gas"], "terms": ["gas", "molecule", "pressure", "kinetic theory"]},
        10: {"unique": ["simple harmonic", "doppler", "time period", "resonance tube", "resonance", "stationary wave", "simple pendulum", "organ pipe", "tuning fork"], "terms": ["oscillation", "amplitude", "frequency", "wave", "string", "sound"]},
        11: {"unique": ["point charge", "coulomb", "electric potential", "gauss", "electric dipole", "capacitor", "electrostatic"], "terms": ["electric field", "charge", "potential", "flux"]},
        12: {"unique": ["potentiometer", "meter bridge", "emf", "ohm's law", "specific resistance", "galvanometer", "resistivity", "electrolyte"], "terms": ["resistance", "current", "cell", "circuit", "wire"]},
        13: {"unique": ["bar magnet", "solenoid", "magnetic moment", "curie", "magnetic field due to"], "terms": ["magnetic field", "magnet", "current carrying", "compass"]},
        14: {"unique": ["electromagnetic induction", "induced current", "induced emf", "alternating current", "transformer", "self inductance", "inductance", "inductor", "lenz"], "terms": ["induction", "flux", "ac", "coil", "resonance", "resonant frequency"]},
        15: {"unique": ["electromagnetic wave", "displacement current", "microwave", "infrared", "radio wave"], "terms": ["wavelength", "radiation", "frequency"]},
        16: {"unique": ["total internal reflection", "focal length", "double slit", "diffraction", "polarisation", "refraction", "prism", "lens", "mirror"], "terms": ["optical", "image", "interference", "light"]},
        17: {"unique": ["photoelectric", "de broglie", "de-broglie", "work function", "photon", "stopping potential"], "terms": ["radiation", "wavelength", "electron"]},
        18: {"unique": ["radioactive", "half life", "binding energy", "bohr", "nuclear", "alpha particle", "beta particle", "gamma ray", "excited state", "ground state"], "terms": ["atom", "nucleus", "spectrum", "isotope"]},
        19: {"unique": ["p-n junction", "pn junction", "rectifier", "transistor", "semiconductor", "zener", "diode", "amplifier"], "terms": ["junction", "current", "voltage"]},
        20: {"unique": ["vernier calliper", "screw gauge", "experimental setup", "apparatus"], "terms": ["experiment", "observe", "reading"]},
    },
    "Chemistry": {
        1: {"unique": ["avogadro", "empirical formula", "molar mass", "mole concept", "stoichiometry"], "terms": ["mole", "molar", "concentration"]},
        2: {"unique": ["quantum number", "quantum numbers", "orbital", "orbitals", "wave function", "atomic spectrum", "photoelectric effect in atom"], "terms": ["electron", "energy level", "atom"]},
        3: {"unique": ["hybridisation", "hybridization", "vsepr", "bond angle", "bond length", "covalent bond", "ionic bond", "dipole moment"], "terms": ["molecular geometry", "resonance", "sigma", "pi bond", "shapes"]},
        4: {"unique": ["enthalpy", "gibbs", "heat of reaction", "spontaneity", "calorimetry", "combustion"], "terms": ["entropy", "reaction", "temperature"]},
        5: {"unique": ["colligative", "osmotic pressure", "raoult", "molality", "molarity", "elevation in boiling point"], "terms": ["solution", "solute", "solvent"]},
        6: {"unique": ["le chatelier", "buffer", "ksp", "solubility product", "equilibrium constant", "weak acid", "weak base", "ionization constant", "ionisation constant", "degree of ionization", "degree of ionisation", "common ion effect"], "terms": ["equilibrium", "ph", "acid", "base", "ionisation", "ionization"]},
        7: {"unique": ["galvanic", "electrolysis", "electrode potential", "cell potential", "faraday", "redox", "oxidation", "reduction", "electrochemical"], "terms": ["cell", "electrode", "electron"]},
        8: {"unique": ["rate constant", "order of reaction", "activation energy", "arrhenius", "reaction mechanism rate", "first order", "second order", "zero order", "half-lives", "kinetics"], "terms": ["rate of reaction", "half life", "rate"]},
        9: {"unique": ["electronegativity", "ionization enthalpy", "atomic radius", "periodic table", "periodicity", "electron affinity"], "terms": ["periodic", "group", "trend"]},
        10: {"unique": ["halogen", "nitrogen", "phosphorus", "sulphur", "sulfur", "boron", "aluminium", "p-block"], "terms": ["oxide", "acid", "compound"]},
        11: {"unique": ["lanthanoid", "actinoid", "transition element", "d-block", "ferromagnetism", "chromium", "manganese"], "terms": ["transition", "metal", "oxidation state"]},
        12: {"unique": ["ligand", "coordination number", "coordination compound", "chelate", "central metal"], "terms": ["complex", "geometry", "magnetic"]},
        13: {"unique": ["distillation", "chromatography", "crystallisation", "crystallization", "fractional distillation", "purification"], "terms": ["organic compound", "characterisation"]},
        14: {"unique": ["nucleophile", "electrophile", "stereoisomer", "optical isomer", "chiral", "homologous series", "reaction mechanism", "iupac name", "iupac nomenclature"], "terms": ["isomer", "carbon", "bond", "functional group"]},
        15: {"unique": ["alkane", "alkene", "alkyne", "benzene", "toluene", "cyclohexane", "aromatic", "hydrocarbon", "methane", "ethene"], "terms": ["organic compound", "double bond"]},
        16: {"unique": ["haloalkane", "haloarene", "alkyl halide", "halogen derivative", "halogenated"], "terms": ["halide", "substitution", "chloro", "bromo", "fluoro"]},
        17: {"unique": ["aldehyde", "ketone", "alcohol", "ester", "ether", "phenol", "carboxylic acid", "benzaldehyde", "grignard"], "terms": ["acid", "carbonyl", "organic compound"]},
        18: {"unique": ["amine", "amide", "diazonium", "nitro compound", "aniline", "isocyanide", "amines"], "terms": ["nitrogen", "organic compound"]},
        19: {"unique": ["carbohydrate", "glucose", "amino acid", "protein", "enzyme", "vitamin", "nucleic acid", "biomolecule", "lipid"], "terms": ["sugar", "polymer"]},
        20: {"unique": ["titration", "indicator", "laboratory method", "practical chemistry", "functional group detected", "detection of functional groups", "salt analysis", "mohr's salt", "potash alum"], "terms": ["experiment", "solution", "functional group"]},
    },
    "Mathematics": {
        1: {"unique": ["greatest integer", "injective", "surjective", "domain of the function", "range of the function", "equivalence relation"], "terms": ["set", "relation", "function", "inverse"]},
        2: {"unique": ["complex number", "quadratic equation", "argument of", "modulus of", "imaginary", "roots of the equation"], "terms": ["complex", "roots", "coefficient"]},
        3: {"unique": ["determinant", "adjoint", "matrix", "matrices", "rank of"], "terms": ["inverse", "row", "column"]},
        4: {"unique": ["permutation", "combination", "number of ways", "arrangements", "committee"], "terms": ["select", "arrange"]},
        5: {"unique": ["binomial theorem", "binomial expansion", "term independent", "coefficient of"], "terms": ["expansion", "power"]},
        6: {"unique": ["arithmetic progression", "geometric progression", "harmonic progression", "a.p.", "g.p.", "nth term", "common ratio"], "terms": ["series", "sum of", "sequence"]},
        7: {"unique": ["continuity", "differentiability", "differentiable", "l'hospital", "limit of", "derivative at", "strictly increasing", "strictly decreasing"], "terms": ["limit", "differentiate", "continuous", "monotonic"]},
        8: {"unique": ["integral", "integrate", "integration", "area under the curve"], "terms": ["definite", "function"]},
        9: {"unique": ["differential equation", "dy/dx", "order and degree", "solution of the differential"], "terms": ["solution", "equation"]},
        10: {"unique": ["parabola", "ellipse", "hyperbola", "conic", "directrix", "eccentricity", "focal chord", "latus rectum"], "terms": ["circle", "tangent", "normal", "line", "point"]},
        11: {"unique": ["direction cosine", "three dimensional", "3d geometry", "plane passing", "shortest distance between"], "terms": ["plane", "line", "distance"]},
        12: {"unique": ["scalar triple", "vector triple", "unit vector", "cross product", "dot product", "vector", "vectors"], "terms": ["magnitude", "direction"]},
        13: {"unique": ["standard deviation", "variance", "random variable", "probability distribution", "mean and variance", "binomial distribution"], "terms": ["probability", "mean", "observation", "distribution"]},
        14: {"unique": ["trigonometric", "sin", "cos", "tan", "cot", "sec", "cosec"], "terms": ["angle", "identity"]},
    },
}

# Terms too generic to be evidence on their own (but still count after a unique hit).
STOP = {"the", "and", "of", "in", "is", "are", "to", "a", "an", "given", "find", "value"}


def norm(text: str) -> str:
    return text.lower().replace("−", "-").replace("–", "-")


def matches(text: str, terms: list[str]) -> list[str]:
    found = []
    for term in terms:
        if term in STOP:
            continue
        pattern = r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])"
        if re.search(pattern, text):
            found.append(term)
    return found


def classify(subject: str, text: str) -> dict | None:
    rules = RULES.get(subject, {})
    if not rules:
        return None
    text = norm(text)
    scored = []
    for num, rule in rules.items():
        unique = matches(text, rule["unique"])
        terms = matches(text, rule["terms"])
        score = 3 * len(unique) + len(terms)
        if score:
            scored.append((score, num, unique, terms))
    if not scored:
        return None
    scored.sort(key=lambda x: (-x[0], x[1]))
    top = scored[0]
    second = scored[1][0] if len(scored) > 1 else 0
    # Require a decisive winner: either two unique hits, or one unique hit with
    # no close competitor. Plain weak words alone never produce a tag.
    if not top[2] or top[0] < second + 2:
        return None
    confidence = "high" if len(top[2]) >= 2 or top[0] >= second + 4 else "medium"
    return {
        "unit_number": top[1],
        "subject": subject,
        "confidence": confidence,
        "hits": top[2] + top[3],
        "score": top[0],
        "runner_up": second,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-confidence", choices=["high", "medium"], default="high")
    args = ap.parse_args()

    syllabus = list(csv.DictReader(SYLLABUS.open(encoding="utf-8")))
    names = {(r["subject"], int(r["unit_number"])): r["unit_name"] for r in syllabus}
    tags: dict[str, dict] = {}
    stats = Counter()
    for path in sorted(TEXT_DIR.glob("*.json")):
        paper = json.loads(path.read_text(encoding="utf-8"))
        for q in paper["questions"]:
            text = q.get("text", "")
            subject = q.get("subject", "")
            stats[f"{subject}:total"] += 1
            if not text.strip():
                stats[f"{subject}:no-text"] += 1
                continue
            result = classify(subject, text)
            if not result:
                stats[f"{subject}:untagged"] += 1
                continue
            if args.min_confidence == "high" and result["confidence"] != "high":
                stats[f"{subject}:medium-skipped"] += 1
                continue
            key = f"{paper['paper_slug']}:{q['q_num']}"
            result["chapter"] = names.get((subject, result["unit_number"]), "")
            result["paper"] = paper["paper_slug"]
            result["q_num"] = q["q_num"]
            result.pop("hits", None)  # keep the data file compact
            tags[key] = result
            stats[f"{subject}:tagged"] += 1

    OUT.write_text(json.dumps(tags, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"tagged {len(tags)} questions -> {OUT}")
    for subject in ("Physics", "Chemistry", "Mathematics"):
        print(subject, {k.split(":")[1]: v for k, v in stats.items() if k.startswith(subject + ":")})
    by_chapter = Counter((t["subject"], t["chapter"]) for t in tags.values())
    print("top chapters:", by_chapter.most_common(12))


if __name__ == "__main__":
    raise SystemExit(main())
