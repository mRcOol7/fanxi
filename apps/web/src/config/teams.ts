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
    hasLogo: true,
  },
  {
    id: "mi",
    shortName: "MI",
    fullName: "Mumbai Indians",
    logoPath: "/assets/teams/mi.png",
    hasLogo: true,
  },
  {
    id: "rcb",
    shortName: "RCB",
    fullName: "Royal Challengers Bengaluru",
    logoPath: "/assets/teams/rcb.png",
    hasLogo: true,
  },
  {
    id: "kkr",
    shortName: "KKR",
    fullName: "Kolkata Knight Riders",
    logoPath: "/assets/teams/kkr.png",
    hasLogo: true,
  },
  {
    id: "gt",
    shortName: "GT",
    fullName: "Gujarat Titans",
    logoPath: "/assets/teams/gt.png",
    hasLogo: true,
  },
  {
    id: "rr",
    shortName: "RR",
    fullName: "Rajasthan Royals",
    logoPath: "/assets/teams/rr.png",
    hasLogo: true,
  },
  {
    id: "srh",
    shortName: "SRH",
    fullName: "Sunrisers Hyderabad",
    logoPath: "/assets/teams/srh.png",
    hasLogo: true,
  },
  {
    id: "dc",
    shortName: "DC",
    fullName: "Delhi Capitals",
    logoPath: "/assets/teams/dc.png",
    hasLogo: true,
  },
  {
    id: "pbks",
    shortName: "PBKS",
    fullName: "Punjab Kings",
    logoPath: "/assets/teams/pbks.png",
    hasLogo: true,
  },
  {
    id: "lsg",
    shortName: "LSG",
    fullName: "Lucknow Super Giants",
    logoPath: "/assets/teams/lsg.png",
    hasLogo: true,
  },
] as const;
