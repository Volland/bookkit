// title: Open review findings
MATCH (r:BookReview)-[f:comments_on]->(c) WHERE f.status = 'open' OR f.status IS NULL RETURN c.title, f.severity, f.kind, f.quote
