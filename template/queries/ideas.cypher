// title: Ideas no chapter introduces
MATCH (i:Idea) OPTIONAL MATCH (c:Chapter)-[r:introduces]->(i) WITH i, count(r) AS n WHERE n = 0 RETURN i.title
