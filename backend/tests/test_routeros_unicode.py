"""Real RouterOS word encoding must accept Persian names during cleanup."""
import os
import sys
from unittest.mock import patch
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault('DATABASE_URL', 'sqlite://')
from librouteros import DEFAULTS
from librouteros.protocol import Encoder
from app.services.mikrotik_client import MikrotikClient

sent=[]
class Api:
    def __init__(self, encoding):
        self.codec=Encoder()
        self.codec.encoding=encoding
    def rawCmd(self, command, *words):
        sent.append(self.codec.encodeSentence(command,*words))
        return iter(())
    def close(self):
        pass

def connect(**kwargs):
    return Api(kwargs.get('encoding',DEFAULTS['encoding']))

with patch('librouteros.connect',side_effect=connect):
    with MikrotikClient('test.invalid','test','test') as client:
        client.remove_simple_queue('um-speed-user-خودم -test')
        client.remove_simple_queue('um-speed-user-ascii-test')
assert any('خودم'.encode('utf-8') in data for data in sent)
assert all(b'/queue/simple/print' in data for data in sent)
print('PASS: Persian and ASCII queue cleanup queries encode correctly without writes')
