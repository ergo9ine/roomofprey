// @ts-check
/** Opcode dispatch table for Pack 1 bytecode handlers. */
import {
  execOp0,
  execOp1,
  execOp2,
  execOp3,
  execOp4,
  execOp5,
  execOp6,
  execOp7,
  execOp8,
  execOp9,
  execOp10,
  execOp11,
  execOp12,
  execOp13,
  execOp14,
} from './exec-ops-a.js';
import {
  execOp15,
  execOp16,
  execOp17,
  execOp18,
  execOp21,
  execOp22,
  execOp23,
  execOp25,
  execOp26,
  execOp27,
  execOp28,
  execOp29,
  execOp30,
  execOp31,
  execOp32,
  execOp33,
  execOp34,
  execOp35,
} from './exec-ops-b.js';
import {
  execOp40,
  execOp41,
  execOp42,
  execOp44,
  execOp45,
  execOp46,
  execOp47,
  execOp48,
  execOp49,
  execOp50,
  execOp52,
  execOp53,
  execOp54,
  execOp55,
  execOp56,
  execOp57,
  execOp58,
  execOp59,
} from './exec-ops-c.js';

/** @type {any} */
export const OP_HANDLERS = [];
OP_HANDLERS[0] = execOp0;
OP_HANDLERS[1] = execOp1;
OP_HANDLERS[2] = execOp2;
OP_HANDLERS[3] = execOp3;
OP_HANDLERS[4] = execOp4;
OP_HANDLERS[5] = execOp5;
OP_HANDLERS[6] = execOp6;
OP_HANDLERS[7] = execOp7;
OP_HANDLERS[8] = execOp8;
OP_HANDLERS[9] = execOp9;
OP_HANDLERS[10] = execOp10;
OP_HANDLERS[11] = execOp11;
OP_HANDLERS[12] = execOp12;
OP_HANDLERS[13] = execOp13;
OP_HANDLERS[14] = execOp14;
OP_HANDLERS[15] = execOp15;
OP_HANDLERS[16] = execOp16;
OP_HANDLERS[17] = execOp17;
OP_HANDLERS[18] = execOp18;
OP_HANDLERS[19] = execOp18;
OP_HANDLERS[20] = execOp18;
OP_HANDLERS[21] = execOp21;
OP_HANDLERS[22] = execOp22;
OP_HANDLERS[23] = execOp23;
OP_HANDLERS[24] = execOp23;
OP_HANDLERS[25] = execOp25;
OP_HANDLERS[26] = execOp26;
OP_HANDLERS[27] = execOp27;
OP_HANDLERS[28] = execOp28;
OP_HANDLERS[29] = execOp29;
OP_HANDLERS[30] = execOp30;
OP_HANDLERS[31] = execOp31;
OP_HANDLERS[32] = execOp32;
OP_HANDLERS[33] = execOp33;
OP_HANDLERS[34] = execOp34;
OP_HANDLERS[35] = execOp35;
OP_HANDLERS[36] = execOp35;
OP_HANDLERS[37] = execOp35;
OP_HANDLERS[38] = execOp35;
OP_HANDLERS[39] = execOp35;
OP_HANDLERS[40] = execOp40;
OP_HANDLERS[41] = execOp41;
OP_HANDLERS[42] = execOp42;
OP_HANDLERS[43] = execOp42;
OP_HANDLERS[44] = execOp44;
OP_HANDLERS[45] = execOp45;
OP_HANDLERS[46] = execOp46;
OP_HANDLERS[47] = execOp47;
OP_HANDLERS[48] = execOp48;
OP_HANDLERS[49] = execOp49;
OP_HANDLERS[50] = execOp50;
OP_HANDLERS[51] = execOp50;
OP_HANDLERS[52] = execOp52;
OP_HANDLERS[53] = execOp53;
OP_HANDLERS[54] = execOp54;
OP_HANDLERS[55] = execOp55;
OP_HANDLERS[56] = execOp56;
OP_HANDLERS[57] = execOp57;
OP_HANDLERS[58] = execOp58;
OP_HANDLERS[59] = execOp59;
