"use strict";
// Display names per hull (sensor, jammer, weapons, defense). Pure data, merged into Sim.SHIPS by sim.js.
(function (root) {
  const NAMES = {
    dd963: { rad: "AN/SPS-40", ecm: "AN/SLQ-32", ssm: "RGM-84", asm: "BGM-109 TASM", tor: "Mk 46", rt: "RUR-5 ASROC", counter: "RIM-7 Sea Sparrow", counterS: "Sea Sparrow" },
    ddg51: { rad: "AN/SPY-1D", ecm: "AN/SLQ-32", ssm: "RGM-84", asm: "LRASM", tor: "Mk 54", rt: "RUM-139 VL-ASROC", counter: "RIM-162 ESSM", lrcounter: "RIM-174 SM-6", counterS: "ESSM", lrcounterS: "SM-6" },
    cg47: { rad: "AN/SPY-1A", ecm: "AN/SLQ-32", ssm: "RGM-84", asm: "LRASM", tor: "Mk 54", rt: "RUM-139 VL-ASROC", counter: "RIM-66 SM-2", lrcounter: "RIM-174 SM-6", counterS: "SM-2", lrcounterS: "SM-6" },
    pr956: { rad: "MR-710", ecm: "MP-407", ssm: "P-270", asm: "P-270", tor: "SET-65", counter: "9M317 Shtil", counterS: "9M317" },
    pr11551: { rad: "MR-760", ecm: "MP-407", ssm: "P-270", asm: "P-270", tor: "SET-65", rt: "RPK-3 Metel", counter: "9M330 Kinzhal", counterS: "9M330" },
    pr1164: { rad: "MR-800", ecm: "MR-404", ssm: "P-1000", asm: "P-1000", tor: "SET-65", counter: "4K33 Osa-M", lrcounter: "S-300F Fort", counterS: "4K33", lrcounterS: "S-300F" },
    t052c: { rad: "Type 346", ecm: "NRJ-6A", ssm: "YJ-62", asm: "YJ-62", tor: "Yu-7", counter: "HQ-10", lrcounter: "HHQ-9", counterS: "HQ-10", lrcounterS: "HHQ-9" },
    t052d: { rad: "Type 346A", ecm: "NRJ-6A", ssm: "YJ-18", asm: "YJ-18", tor: "Yu-7", rt: "Yu-8", counter: "HQ-10", lrcounter: "HHQ-9", counterS: "HQ-10", lrcounterS: "HHQ-9" },
    t055: { rad: "Type 346B", ecm: "NRJ-6A", ssm: "YJ-18", asm: "YJ-21", tor: "Yu-7", rt: "Yu-8", counter: "HQ-10", lrcounter: "HHQ-9B", counterS: "HQ-10", lrcounterS: "HHQ-9B" },
  };
  if (typeof module !== "undefined" && module.exports) module.exports = NAMES; else root.ShipNames = NAMES;
})(typeof self !== "undefined" ? self : this);
