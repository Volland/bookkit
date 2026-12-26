// title: Claims without support
MATCH (c:Claim) OPTIONAL MATCH (c)-[s:supported_by]->(x) WITH c, count(s) AS n WHERE n = 0 RETURN c.title
