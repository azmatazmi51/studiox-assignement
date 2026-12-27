/** Hand-written master data and performance profiles behind the generated records. */
import type { OperationalStatus } from "../src/types/factory";

export interface FactoryProfile {
  code: string;
  name: string;
  location: string;
  /** Baseline monthly target in units. */
  monthlyTarget: number;
  lines: number;
  status: OperationalStatus;
  commissionedOn: string;
  /** Indexes into PRODUCTS. */
  products: number[];
  /** Production achievement at the start and the end of the data set (1 = on target). */
  achievement: [from: number, to: number];
  utilization: number;
  lateRate: number;
  firstPassYield: number;
  /** Days of stock the plant tends to hold. */
  stockCover: number;
  /** False keeps the monthly target flat (no growth or season). */
  seasonal: boolean;
}

/** `cycle` is the ideal machine time per unit in minutes, summed over every process step. */
export const PRODUCTS = [
  {
    sku: "NX-PCB-100",
    name: "Smart Meter PCB Assembly",
    category: "PCB Assemblies",
    unitCost: 1450,
    cycle: 54,
  },
  { sku: "NX-PCB-210", name: "Automotive ECU Board", category: "PCB Assemblies", unitCost: 4200, cycle: 102 },
  { sku: "NX-PWR-120", name: "65W USB-C Charger", category: "Power Electronics", unitCost: 780, cycle: 36 },
  {
    sku: "NX-PWR-340",
    name: "1.5 kVA Solar Inverter",
    category: "Power Electronics",
    unitCost: 8900,
    cycle: 186,
  },
  {
    sku: "NX-BAT-050",
    name: "Li-ion Battery Pack 48V",
    category: "Energy Storage",
    unitCost: 12400,
    cycle: 210,
  },
  { sku: "NX-IOT-010", name: "Industrial IoT Gateway", category: "Connectivity", unitCost: 5600, cycle: 120 },
  { sku: "NX-IOT-025", name: "LoRa Sensor Node", category: "Connectivity", unitCost: 950, cycle: 42 },
  { sku: "NX-NET-200", name: "Dual-Band Wi-Fi Router", category: "Connectivity", unitCost: 1650, cycle: 60 },
  { sku: "NX-DSP-070", name: "7-inch Touch Display Module", category: "Displays", unitCost: 2300, cycle: 78 },
  { sku: "NX-LED-300", name: "LED Driver Module", category: "Lighting", unitCost: 420, cycle: 27 },
  { sku: "NX-CAM-400", name: "IP Security Camera", category: "Imaging", unitCost: 2850, cycle: 84 },
  { sku: "NX-CTL-150", name: "PLC Controller Unit", category: "Automation", unitCost: 7600, cycle: 144 },
] as const;

export const FACTORIES: FactoryProfile[] = [
  // Seven plants that generally perform well
  {
    code: "FAC-01",
    name: "Delhi Electronics Plant",
    location: "Delhi, NCT",
    monthlyTarget: 24000,
    lines: 8,
    status: "OPERATIONAL",
    commissionedOn: "2009-04-12",
    products: [0, 2, 7, 9, 10],
    achievement: [0.99, 1.01],
    utilization: 0.87,
    lateRate: 0.03,
    firstPassYield: 0.979,
    stockCover: 17,
    seasonal: true,
  },
  // Two plants with significant production challenges: Noida and Lucknow
  {
    code: "FAC-02",
    name: "Noida Manufacturing Plant",
    location: "Noida, Uttar Pradesh",
    monthlyTarget: 12000,
    lines: 5,
    status: "PARTIAL",
    commissionedOn: "2012-08-20",
    products: [1, 5, 8, 11],
    achievement: [0.84, 0.67],
    utilization: 0.64,
    lateRate: 0.21,
    firstPassYield: 0.928,
    stockCover: 13,
    seasonal: false,
  },
  {
    code: "FAC-03",
    name: "Bangalore Electronics Plant",
    location: "Bengaluru, Karnataka",
    monthlyTarget: 30000,
    lines: 10,
    status: "OPERATIONAL",
    commissionedOn: "2006-01-30",
    products: [0, 1, 5, 6, 7],
    achievement: [1.0, 1.02],
    utilization: 0.89,
    lateRate: 0.025,
    firstPassYield: 0.984,
    stockCover: 15,
    seasonal: true,
  },
  {
    code: "FAC-04",
    name: "Pune Manufacturing Plant",
    location: "Pune, Maharashtra",
    monthlyTarget: 21000,
    lines: 7,
    status: "OPERATIONAL",
    commissionedOn: "2010-11-05",
    products: [1, 3, 4, 11],
    achievement: [0.98, 1.0],
    utilization: 0.86,
    lateRate: 0.035,
    firstPassYield: 0.977,
    stockCover: 19,
    seasonal: true,
  },
  {
    code: "FAC-05",
    name: "Chennai Electronics Plant",
    location: "Chennai, Tamil Nadu",
    monthlyTarget: 27000,
    lines: 9,
    status: "OPERATIONAL",
    commissionedOn: "2008-06-18",
    products: [2, 6, 8, 9, 10],
    achievement: [1.0, 1.01],
    utilization: 0.88,
    lateRate: 0.03,
    firstPassYield: 0.981,
    stockCover: 16,
    seasonal: true,
  },
  {
    code: "FAC-06",
    name: "Hyderabad Manufacturing Plant",
    location: "Hyderabad, Telangana",
    monthlyTarget: 19500,
    lines: 7,
    status: "OPERATIONAL",
    commissionedOn: "2013-02-14",
    products: [3, 5, 7, 11],
    achievement: [0.97, 0.99],
    utilization: 0.85,
    lateRate: 0.04,
    firstPassYield: 0.975,
    stockCover: 21,
    seasonal: true,
  },
  {
    code: "FAC-07",
    name: "Mumbai Electronics Plant",
    location: "Navi Mumbai, Maharashtra",
    monthlyTarget: 22500,
    lines: 8,
    status: "OPERATIONAL",
    commissionedOn: "2007-09-25",
    products: [0, 2, 8, 10],
    achievement: [0.99, 0.99],
    utilization: 0.84,
    lateRate: 0.04,
    firstPassYield: 0.976,
    stockCover: 26,
    seasonal: true,
  },
  // Two plants with moderate issues: Jaipur and Kolkata
  {
    code: "FAC-08",
    name: "Jaipur Manufacturing Plant",
    location: "Jaipur, Rajasthan",
    monthlyTarget: 14500,
    lines: 5,
    status: "OPERATIONAL",
    commissionedOn: "2015-03-09",
    products: [0, 6, 7, 9],
    achievement: [0.94, 0.87],
    utilization: 0.74,
    lateRate: 0.12,
    firstPassYield: 0.951,
    stockCover: 24,
    seasonal: true,
  },
  {
    code: "FAC-09",
    name: "Ahmedabad Electronics Plant",
    location: "Ahmedabad, Gujarat",
    monthlyTarget: 18000,
    lines: 6,
    status: "OPERATIONAL",
    commissionedOn: "2014-07-22",
    products: [2, 3, 4, 9],
    achievement: [0.98, 1.0],
    utilization: 0.86,
    lateRate: 0.035,
    firstPassYield: 0.978,
    stockCover: 18,
    seasonal: true,
  },
  {
    code: "FAC-10",
    name: "Kolkata Manufacturing Plant",
    location: "Kolkata, West Bengal",
    monthlyTarget: 15500,
    lines: 5,
    status: "MAINTENANCE",
    commissionedOn: "2011-12-01",
    products: [1, 6, 8, 11],
    achievement: [0.83, 0.89],
    utilization: 0.76,
    lateRate: 0.13,
    firstPassYield: 0.956,
    stockCover: 34,
    seasonal: true,
  },
  {
    code: "FAC-11",
    name: "Lucknow Electronics Plant",
    location: "Lucknow, Uttar Pradesh",
    monthlyTarget: 13000,
    lines: 5,
    status: "PARTIAL",
    commissionedOn: "2016-10-17",
    products: [0, 4, 9, 10],
    achievement: [0.8, 0.74],
    utilization: 0.67,
    lateRate: 0.17,
    firstPassYield: 0.938,
    stockCover: 47,
    seasonal: true,
  },
];
