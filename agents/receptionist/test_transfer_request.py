"""Does this sentence ask for a person? French and English, as callers really say it."""

import unittest

from transfer_request import cancels_request, wants_person

YES = [
    # English
    "Can I speak to a person?",
    "I want to talk to someone, please.",
    "Could I talk to a real human?",
    "I'd like to speak with the manager.",
    "Transfer me.",
    "Can you transfer me to somebody?",
    "Please put me through to the office.",
    "Connect me with your team.",
    "Is there someone I can talk to?",
    "Is there anybody there I could speak with?",
    "Give me a real person.",
    "I want a human.",
    "Agent.",
    "Representative, please!",
    "Can I speak to Marc?",
    "No, I want to speak to a person.",
    # French
    "Je veux parler à quelqu'un.",
    "Je voudrais parler à une personne.",
    "Est-ce que je peux parler à un humain?",
    "Puis-je parler à un agent, s'il vous plaît?",
    "J'aimerais parler avec le gérant.",
    "Je veux parler au propriétaire.",
    "Transférez-moi.",
    "Pouvez-vous me transférer?",
    "Passez-moi quelqu'un.",
    "Peux-tu me passer un vrai humain?",
    "Je voudrais parler à une vraie personne.",
    "Mettez-moi en communication avec votre équipe.",
    "Un agent, s'il vous plaît.",
    "Est-ce que je pourrais parler à Marc?",
    "Je préfère parler à quelqu'un de l'équipe.",
]

NO = [
    None,
    "",
    "Hello?",
    "My sink is leaking.",
    "I need someone to fix my sink.",
    "I need a technician tomorrow.",
    "I need a plumber.",
    "I spoke to someone yesterday.",
    "I was talking to your technician last week.",
    "Am I talking to a real person?",
    "Are you a real person?",
    "Can someone call me back?",
    "I don't want to talk to a person.",
    "No need to transfer me.",
    "Can I talk to you about my furnace?",
    "I have to talk to my husband.",
    "I have to speak to the owner first.",
    "J'ai besoin de quelqu'un pour réparer ma toilette.",
    "J'ai besoin d'un technicien demain.",
    "J'ai parlé à quelqu'un hier.",
    "Est-ce que je parle à une vraie personne?",
    "Je ne veux pas parler à quelqu'un.",
    "Je dois en parler à ma femme.",
    "Est-ce que je peux parler français?",
    "Quelqu'un peut me rappeler?",
    "Je n'ai parlé à personne.",
    "Pas besoin de me transférer.",
    "Mon nom est Marc Tremblay.",
]


class WantsPersonTests(unittest.TestCase):
    def test_requests_are_recognized(self):
        for text in YES:
            with self.subTest(text):
                self.assertTrue(wants_person(text))

    def test_other_sentences_never_ring_an_employee(self):
        for text in NO:
            with self.subTest(text):
                self.assertFalse(wants_person(text))

    def test_a_change_of_mind(self):
        for text in ("Never mind.", "Laissez faire.", "Finalement, laissez tomber.", "Don't transfer me."):
            with self.subTest(text):
                self.assertTrue(cancels_request(text))
        self.assertFalse(cancels_request("Transférez-moi."))


if __name__ == "__main__":
    unittest.main()
