"use strict";
// Display names per hull (sensor, jammer, weapons, defense). Pure data, merged into Sim.SHIPS by sim.js.
(function (root) {
  const NAMES = {
    dd963: { rad: "AN/SPS-40", ecm: "AN/SLQ-32", ssm: "RGM-84", asm: "BGM-109 TASM", tor: "Mk 46", rt: "RUR-5 ASROC", sam: "RIM-7 Sea Sparrow", samS: "Sea Sparrow" },
    ddg51: { rad: "AN/SPY-1D", ecm: "AN/SLQ-32", ssm: "RGM-84", asm: "LRASM", tor: "Mk 54", rt: "RUM-139 VL-ASROC", sam: "RIM-162 ESSM", lrsam: "RIM-174 SM-6", samS: "ESSM", lrsamS: "SM-6" },
    cg47: { rad: "AN/SPY-1A", ecm: "AN/SLQ-32", ssm: "RGM-84", asm: "LRASM", tor: "Mk 54", rt: "RUM-139 VL-ASROC", sam: "RIM-66 SM-2", lrsam: "RIM-174 SM-6", samS: "SM-2", lrsamS: "SM-6" },
    pr956: { rad: "MR-710", ecm: "MP-407", ssm: "P-270", asm: "P-270", tor: "SET-65", sam: "9M317 Shtil", samS: "9M317" },
    pr11551: { rad: "MR-760", ecm: "MP-407", ssm: "P-270", asm: "P-270", tor: "SET-65", rt: "RPK-3 Metel", sam: "9M330 Kinzhal", samS: "9M330" },
    pr1164: { rad: "MR-800", ecm: "MR-404", ssm: "P-1000", asm: "P-1000", tor: "SET-65", sam: "4K33 Osa-M", lrsam: "S-300F Fort", samS: "4K33", lrsamS: "S-300F" },
    t052c: { rad: "Type 346", ecm: "NRJ-6A", ssm: "YJ-62", asm: "YJ-62", tor: "Yu-7", sam: "HQ-10", lrsam: "HHQ-9", samS: "HQ-10", lrsamS: "HHQ-9" },
    t052d: { rad: "Type 346A", ecm: "NRJ-6A", ssm: "YJ-18", asm: "YJ-18", tor: "Yu-7", rt: "Yu-8", sam: "HQ-10", lrsam: "HHQ-9", samS: "HQ-10", lrsamS: "HHQ-9" },
    t055: { rad: "Type 346B", ecm: "NRJ-6A", ssm: "YJ-18", asm: "YJ-21", tor: "Yu-7", rt: "Yu-8", sam: "HQ-10", lrsam: "HHQ-9B", samS: "HQ-10", lrsamS: "HHQ-9B" },
  };
  if (typeof module !== "undefined" && module.exports) module.exports = NAMES; else root.ShipNames = NAMES;
})(typeof self !== "undefined" ? self : this);
