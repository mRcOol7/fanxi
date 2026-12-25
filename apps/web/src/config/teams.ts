export type TeamId =
  | "csk"
  | "mi"
  | "rcb"
  | "kkr"
  | "gt"
  | "rr"
  | "srh"
  | "dc"
  | "pbks"
  | "lsg";

export interface IplTeam {
  id: TeamId;
  shortName: string;
  fullName: string;
  logoPath: string;
  hasLogo: boolean;
}

export const IPL_TEAMS: readonly IplTeam[] = [
  {
    id: "csk",
    shortName: "CSK",
    fullName: "Chennai Super Kings",
    logoPath: "/assets/teams/csk.png",
    hasLogo: false,
  },
  {
    id: "mi",
    shortName: "MI",
    fullName: "Mumbai Indians",
    logoPath: "/assets/teams/mi.png",
    hasLogo: false,
  },
  {
    id: "rcb",
    shortName: "RCB",
    fullName: "Royal Challengers Bengaluru",
    logoPath: "/assets/teams/rcb.png",
    hasLogo: false,
  },
  {
    id: "kkr",
    shortName: "KKR",
    fullName: "Kolkata Knight Riders",
    logoPath: "/assets/teams/kkr.png",
    hasLogo: false,
  },
  {
    id: "gt",
    shortName: "GT",
    fullName: "Gujarat Titans",
    logoPath: "/assets/teams/gt.png",
    hasLogo: false,
  },
  {
    id: "rr",
    shortName: "RR",
    fullName: "Rajasthan Royals",
    logoPath: "/assets/teams/rr.png",
    hasLogo: false,
  },
  {
    id: "srh",
    shortName: "SRH",
    fullName: "Sunrisers Hyderabad",
    logoPath: "/assets/teams/srh.png",
    hasLogo: false,
  },
  {
    id: "dc",
    shortName: "DC",
    fullName: "Delhi Capitals",
    logoPath: "/assets/teams/dc.png",
    hasLogo: false,
  },
  {
    id: "pbks",
    shortName: "PBKS",
    fullName: "Punjab Kings",
    logoPath: "/assets/teams/pbks.png",
    hasLogo: false,
  },
  {
    id: "lsg",
    shortName: "LSG",
    fullName: "Lucknow Super Giants",
    logoPath: "/assets/teams/lsg.png",
    hasLogo: false,
  },
] as const;
