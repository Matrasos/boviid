"""Derived review flags, shared by imports, decisions and the data migration."""


def required_review_ids(animals, issues):
    """Match issues_for_animals: direct, event, candidate and merged-card links.

    Accept querysets so the migration can use historical models and its DB alias.
    Build the set once rather than scanning all candidate lists for every animal.
    """
    redirects = {
        str(source): str(target)
        for source, target in animals.exclude(merged_into=None).values_list(
            "pk", "merged_into_id"
        )
    }
    referenced = set()
    for animal_id, event_animal_id, candidates in issues.filter(
        status__in=["open", "deferred"]
    ).values_list("animal_id", "event__animal_id", "candidates"):
        referenced.update(str(value) for value in (animal_id, event_animal_id) if value)
        referenced.update(map(str, candidates))
    return {redirects.get(value, value) for value in referenced}


def sync_review_flags(animals, issues, ids=None):
    required = required_review_ids(animals, issues)
    current = animals.filter(merged_into=None)
    if ids is not None:
        current = current.filter(pk__in=ids)
    # Intersect with real IDs before filtering UUID columns; candidates are JSON.
    marked = [pk for pk in current.values_list("pk", flat=True) if str(pk) in required]
    current.filter(needs_review=False, pk__in=marked).update(needs_review=True)
    current.filter(needs_review=True).exclude(pk__in=marked).update(needs_review=False)
