SELECT MIN (dpd.created_at + INTERVAL '3 hours') as fastest, MAX (dpd.created_at + INTERVAL '3 hours') as slowest
FROM e
JOIN dpd
ON e.id = dpd.e_id
WHERE 
    e.a_type_id IS NOT NULL
    AND s_t
        BETWEEN '${START_TIME}'
        AND '${END_TIME}'
    AND i_id = 1