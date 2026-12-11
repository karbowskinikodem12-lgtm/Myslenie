#!/usr/bin/env python3
"""App Store Connect API helper for the TestFlight workflow.

Prepares everything needed to sign MINDSTRONG on a CI Mac that has no stored
certificates, using only an App Store Connect API key:

  1. checks that the app record exists in App Store Connect
  2. registers the bundle ID (if needed) and enables the HealthKit capability
  3. creates a fresh Apple Distribution certificate from a CSR made on the runner
     (older CI certificates are revoked first so Apple's limit is never hit;
     revoking a distribution certificate does not affect builds already uploaded)
  4. creates an App Store provisioning profile for it

Usage:  asc.py prepare <workdir>
Env:    ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, BUNDLE_ID, RUN_NUMBER
Writes: <workdir>/distribution.cer, <workdir>/profile.mobileprovision,
        and prints PROFILE_NAME=... for the workflow.
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import jwt  # PyJWT

API = "https://api.appstoreconnect.apple.com/v1"
PROFILE_PREFIX = "MINDSTRONG CI"


def token() -> str:
    with open(os.environ["ASC_KEY_PATH"], "r") as f:
        key = f.read()
    now = int(time.time())
    payload = {"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 15 * 60, "aud": "appstoreconnect-v1"}
    return jwt.encode(payload, key, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})


def call(method: str, path: str, body=None, query=None):
    url = API + path
    if query:
        url += "?" + urllib.parse.urlencode(query)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + token())
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read()
            return resp.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        return e.code, {"error": raw}


def must(status, payload, what):
    if status >= 300:
        sys.exit(f"::error::{what} failed (HTTP {status}): {payload.get('error', payload)}")
    return payload


def find_app(bundle_id):
    status, res = call("GET", "/apps", query={"filter[bundleId]": bundle_id})
    must(status, res, "Looking up the app in App Store Connect")
    apps = [a for a in res.get("data", []) if a["attributes"].get("bundleId") == bundle_id]
    return apps[0] if apps else None


def ensure_bundle_id(bundle_id):
    status, res = call("GET", "/bundleIds", query={"filter[identifier]": bundle_id, "limit": 200})
    must(status, res, "Listing bundle IDs")
    matches = [b for b in res.get("data", []) if b["attributes"]["identifier"] == bundle_id]
    if matches:
        bid = matches[0]["id"]
        print(f"Bundle ID {bundle_id} already registered")
    else:
        body = {"data": {"type": "bundleIds",
                         "attributes": {"identifier": bundle_id, "name": "MINDSTRONG", "platform": "IOS"}}}
        bid = must(*call("POST", "/bundleIds", body), "Registering bundle ID")["data"]["id"]
        print(f"Registered bundle ID {bundle_id}")

    status, caps = call("GET", f"/bundleIds/{bid}/bundleIdCapabilities")
    must(status, caps, "Reading capabilities")
    if not any(c["attributes"].get("capabilityType") == "HEALTHKIT" for c in caps.get("data", [])):
        body = {"data": {"type": "bundleIdCapabilities",
                         "attributes": {"capabilityType": "HEALTHKIT"},
                         "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}}}}}
        status, res = call("POST", "/bundleIdCapabilities", body)
        if status >= 300 and status != 409:
            must(status, res, "Enabling HealthKit capability")
        print("Enabled HealthKit capability")
    else:
        print("HealthKit capability already enabled")
    return bid


def rotate_certificates(csr_pem):
    status, res = call("GET", "/certificates", query={"filter[certificateType]": "DISTRIBUTION", "limit": 200})
    must(status, res, "Listing certificates")
    certs = sorted(res.get("data", []), key=lambda c: c["attributes"].get("expirationDate", ""))
    # Keep at most one older certificate so a new one can always be created.
    while len(certs) >= 2:
        old = certs.pop(0)
        s, r = call("DELETE", f"/certificates/{old['id']}")
        print(f"Revoked old distribution certificate {old['id']} (HTTP {s})")
    body = {"data": {"type": "certificates",
                     "attributes": {"certificateType": "DISTRIBUTION", "csrContent": csr_pem}}}
    cert = must(*call("POST", "/certificates", body), "Creating distribution certificate")["data"]
    print(f"Created distribution certificate {cert['id']}")
    return cert


def create_profile(bid, cert_id, bundle_id, run_number):
    status, res = call("GET", "/profiles", query={"filter[profileType]": "IOS_APP_STORE", "limit": 200})
    must(status, res, "Listing profiles")
    for p in res.get("data", []):
        if p["attributes"]["name"].startswith(PROFILE_PREFIX):
            call("DELETE", f"/profiles/{p['id']}")
            print(f"Deleted old CI profile {p['attributes']['name']}")
    name = f"{PROFILE_PREFIX} {bundle_id} {run_number}"
    body = {"data": {"type": "profiles",
                     "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
                     "relationships": {
                         "bundleId": {"data": {"type": "bundleIds", "id": bid}},
                         "certificates": {"data": [{"type": "certificates", "id": cert_id}]}}}}
    profile = must(*call("POST", "/profiles", body), "Creating provisioning profile")["data"]
    print(f"Created provisioning profile '{name}'")
    return name, profile


def main():
    if len(sys.argv) != 3 or sys.argv[1] != "prepare":
        sys.exit(__doc__)
    workdir = sys.argv[2]
    bundle_id = os.environ["BUNDLE_ID"]

    # Register the bundle ID first: App Store Connect's "New App" form needs it to exist.
    bid = ensure_bundle_id(bundle_id)
    if not find_app(bundle_id):
        sys.exit(f"::error::Bundle ID '{bundle_id}' is registered (with HealthKit), but no app uses it yet. "
                 "Create the app in App Store Connect › Apps › + › New App, choose this bundle ID, "
                 "then run this workflow again.")
    with open(os.path.join(workdir, "request.csr")) as f:
        csr = f.read()
    cert = rotate_certificates(csr)
    with open(os.path.join(workdir, "distribution.cer"), "wb") as f:
        f.write(base64.b64decode(cert["attributes"]["certificateContent"]))
    name, profile = create_profile(bid, cert["id"], bundle_id, os.environ.get("RUN_NUMBER", "0"))
    with open(os.path.join(workdir, "profile.mobileprovision"), "wb") as f:
        f.write(base64.b64decode(profile["attributes"]["profileContent"]))
    print(f"PROFILE_NAME={name}")


if __name__ == "__main__":
    main()
