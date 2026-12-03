"""Refresh the grouped, on-chain Defender catalog (run from the project root)."""
import base64
import binascii
import collections
import json
import re
import time
import urllib.request
from pathlib import Path

CONTRACT = "EQDkOBHZfCRveplFeRXwY9-4Eamze4lDfBSELLz9I9gphxlO"


def friendly_address(raw):
    workchain, account = raw.split(":")
    payload = bytes([0x11, int(workchain) & 255]) + bytes.fromhex(account)
    checksum = binascii.crc_hqx(payload, 0).to_bytes(2, "big")
    return base64.urlsafe_b64encode(payload + checksum).decode().rstrip("=")


def attribute(item, name):
    return next((a["value"] for a in item["metadata"]["attributes"] if a["trait_type"] == name), "")


def main():
    groups = collections.defaultdict(list)
    offset = 0
    while True:
        url = f"https://tonapi.io/v2/nfts/collections/{CONTRACT}/items?limit=100&offset={offset}"
        with urllib.request.urlopen(url) as response:
            batch = json.load(response)["nft_items"]
        for item in batch:
            if not item.get("verified"):
                raise ValueError("Unverified collection item")
            groups[item["metadata"]["image"]].append(item)
        if len(batch) < 100:
            break
        offset += 100
        time.sleep(1)

    catalog = []
    for copies in groups.values():
        first = min(copies, key=lambda i: int(attribute(i, "Номер NFT").split("/")[0]))
        metadata = first["metadata"]
        edition = int(re.search(r"\d+", attribute(first, "Тираж"))[0])
        if len(copies) != edition:
            raise ValueError("Incomplete edition; keep the previous catalog")
        rarity = {"Редкие": "Rare"}[attribute(first, "Редкость")]
        # A card represents the edition, not the individual copy's serial number.
        catalog.append({
            "id": "def-" + attribute(first, "Боец").split("/")[0],
            "name": re.sub(r"\s+#\d+/\d+$", "", metadata["name"]),
            "description": re.sub(r"\s*Экземпляр \d+ из \d+\.$", "", metadata["description"]),
            "image": next(p["url"] for p in first["previews"] if p["resolution"] == "500x500"),
            "imageFull": metadata["image"],
            "rarity": rarity,
            "edition": edition,
            "attributes": [{"label": a["trait_type"], "value": a["value"]}
                           for a in metadata["attributes"]
                           if a["trait_type"] not in ("Редкость", "Тираж", "Номер NFT")],
            "getgemsUrl": f"https://getgems.io/collection/{CONTRACT}/{friendly_address(first['address'])}",
        })
    if not catalog:
        raise ValueError("Empty collection; keep the previous catalog")
    catalog.sort(key=lambda item: item["id"])
    Path("src/lib/defenders-catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print(f"Imported {len(catalog)} editions / {sum(i['edition'] for i in catalog)} NFT copies")


if __name__ == "__main__":
    main()