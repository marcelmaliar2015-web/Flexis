/** Known application platforms, matched on the job link's host name. */
const PLATFORMS: { match: RegExp; name: string }[] = [
  { match: /(^|\.)myworkdayjobs\.com$|(^|\.)myworkday(site)?\.com$|(^|\.)workday\.com$/, name: "Workday" },
  { match: /(^|\.)greenhouse\.io$/, name: "Greenhouse" },
  { match: /(^|\.)lever\.co$/, name: "Lever" },
  { match: /(^|\.)ashbyhq\.com$/, name: "Ashby" },
  { match: /(^|\.)icims\.com$/, name: "iCIMS" },
  { match: /(^|\.)smartrecruiters\.com$/, name: "SmartRecruiters" },
  { match: /(^|\.)jobvite\.com$/, name: "Jobvite" },
  { match: /(^|\.)taleo\.net$/, name: "Taleo" },
  { match: /(^|\.)oraclecloud\.com$/, name: "Oracle Cloud" },
  { match: /(^|\.)successfactors\.(com|eu)$|(^|\.)sapsf\.com$/, name: "SuccessFactors" },
  { match: /(^|\.)bamboohr\.com$/, name: "BambooHR" },
  { match: /(^|\.)workable\.com$/, name: "Workable" },
  { match: /(^|\.)breezy\.hr$/, name: "Breezy HR" },
  { match: /(^|\.)applytojob\.com$|(^|\.)jazzhr\.com$/, name: "JazzHR" },
  { match: /(^|\.)rippling\.com$|(^|\.)rippling-ats\.com$/, name: "Rippling" },
  { match: /(^|\.)recruitee\.com$/, name: "Recruitee" },
  { match: /(^|\.)teamtailor\.com$/, name: "Teamtailor" },
  { match: /(^|\.)paylocity\.com$/, name: "Paylocity" },
  { match: /(^|\.)ultipro\.com$|(^|\.)ukg\.(com|net)$/, name: "UKG" },
  { match: /(^|\.)adp\.com$/, name: "ADP" },
  { match: /(^|\.)dayforcehcm\.com$/, name: "Dayforce" },
  { match: /(^|\.)paycomonline\.(com|net)$/, name: "Paycom" },
  { match: /(^|\.)pinpointhq\.com$/, name: "Pinpoint" },
  { match: /(^|\.)dover\.com$/, name: "Dover" },
  { match: /(^|\.)gem\.com$/, name: "Gem" },
  { match: /(^|\.)eightfold\.ai$/, name: "Eightfold" },
  { match: /(^|\.)avature\.net$/, name: "Avature" },
  { match: /(^|\.)phenompeople\.com$/, name: "Phenom" },
  { match: /(^|\.)csod\.com$/, name: "Cornerstone" },
  { match: /(^|\.)jobdiva\.com$/, name: "JobDiva" },
  { match: /(^|\.)careers-page\.com$|(^|\.)manatal\.com$/, name: "Manatal" },
  { match: /(^|\.)zohorecruit\.(com|eu|in)$/, name: "Zoho Recruit" },
  { match: /(^|\.)freshteam\.com$/, name: "Freshteam" },
  { match: /(^|\.)comeet\.(com|co)$/, name: "Comeet" },
  { match: /(^|\.)personio\.(com|de)$/, name: "Personio" },
  { match: /(^|\.)hiringthing\.com$/, name: "HiringThing" },
  { match: /(^|\.)isolvedhire\.com$/, name: "isolved Hire" },
  { match: /(^|\.)clearcompany\.com$/, name: "ClearCompany" },
  { match: /(^|\.)hrmdirect\.com$/, name: "HRM Direct" },
  { match: /(^|\.)trinethire\.com$/, name: "TriNet Hire" },
  { match: /(^|\.)bullhornstaffing\.com$/, name: "Bullhorn" },
  { match: /(^|\.)wellfound\.com$|(^|\.)angel\.co$/, name: "Wellfound" },
  { match: /(^|\.)linkedin\.com$/, name: "LinkedIn" },
  { match: /(^|\.)indeed\.com$/, name: "Indeed" },
  { match: /(^|\.)ziprecruiter\.com$/, name: "ZipRecruiter" },
  { match: /(^|\.)dice\.com$/, name: "Dice" },
  { match: /(^|\.)jobright\.ai$/, name: "jobright" },
  { match: /(^|\.)himalayas\.app$/, name: "Himalayas" },
];

export type JobLinkInfo = { host: string; platform: string; known: boolean };

/** Platform and short host of a job link; unknown hosts are the company's own careers site. */
export function jobLinkInfo(link: string): JobLinkInfo | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const known = PLATFORMS.find((platform) => platform.match.test(host));
  return known ? { host, platform: known.name, known: true } : { host, platform: "Company site", known: false };
}
