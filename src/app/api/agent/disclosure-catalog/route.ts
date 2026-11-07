import questionnaire from "../../../../content/profile/questionnaire.json";
export function GET() { return Response.json(questionnaire, { headers: { "Cache-Control": "public, max-age=3600" } }); }
