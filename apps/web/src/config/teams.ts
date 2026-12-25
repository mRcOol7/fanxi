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
}

export const IPL_TEAMS: readonly IplTeam[] = [
  {
    id: "csk",
    shortName: "CSK",
    fullName: "Chennai Super Kings",
    logoPath: "/assets/teams/csk.png",
  },
  {
    id: "mi",
    shortName: "MI",
    fullName: "Mumbai Indians",
    logoPath: "/assets/teams/mi.png",
  },
  {
    id: "rcb",
    shortName: "RCB",
    fullName: "Royal Challengers Bengaluru",
    logoPath: "/assets/teams/rcb.png",
  },
  {
    id: "kkr",
    shortName: "KKR",
    fullName: "Kolkata Knight Riders",
    logoPath: "/assets/teams/kkr.png",
  },
  {
    id: "gt",
    shortName: "GT",
    fullName: "Gujarat Titans",
    logoPath: "/assets/teams/gt.png",
  },
  {
    id: "rr",
    shortName: "RR",
    fullName: "Rajasthan Royals",
    logoPath: "/assets/teams/rr.png",
  },
  {
    id: "srh",
    shortName: "SRH",
    fullName: "Sunrisers Hyderabad",
    logoPath: "/assets/teams/srh.png",
  },
  {
    id: "dc",
    shortName: "DC",
    fullName: "Delhi Capitals",
    logoPath: "/assets/teams/dc.png",
  },
  {
    id: "pbks",
    shortName: "PBKS",
    fullName: "Punjab Kings",
    logoPath: "/assets/teams/pbks.png",
  },
  {
    id: "lsg",
    shortName: "LSG",
    fullName: "Lucknow Super Giants",
    logoPath: "/assets/teams/lsg.png",
  },
] as const;
